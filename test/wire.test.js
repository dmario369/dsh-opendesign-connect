import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";

import { OpenDesignAdapter } from "../lib/adapter.js";
import { buildRetryPolicy, imageRequestTarget, messageHasImages, prepareImages } from "../lib/adapter-helpers.js";
import { assertUsableApiKey, LlmError } from "../lib/compat.js";
import {
	assertMutationRequest,
	createSettingsBinding,
	jsonResponse,
	mapLimit,
	readJsonBody,
	requireCredential,
	resolveCredential,
	wireBase
} from "../lib/host-helpers.js";
import { SUPPORTED_PROTOCOLS, endpointFor, mapStopReason, mapUsage, parseDsmlToolCalls, streamVia, toPiContext, toPiModel } from "../lib/pi-wire.js";

test("endpointFor normalizes gateway base URLs per protocol", () => {
	assert.equal(endpointFor("https://example.test/v1/", "openai-completions"), "https://example.test/v1");
	assert.equal(endpointFor("https://example.test/v1", "openai-responses"), "https://example.test/v1");
	assert.equal(endpointFor("https://example.test", "openai-completions"), "https://example.test/v1");
	assert.equal(endpointFor("https://example.test/v1", "anthropic-messages"), "https://example.test");
});

test("toPiModel maps thinking levels, modalities and protocol compat", () => {
	const model = toPiModel({
		id: "deepseek-v4.1-flash",
		resolved: { name: "DeepSeek", api: "openai-completions", reasoning: true, offWire: "none", efforts: ["low", "high", "max"], input: ["text", "image"], contextWindow: 500000, maxTokens: 8192 },
		baseURL: "https://api.test/v1",
		provider: "opendesign-go-cn"
	});
	assert.equal(model.api, "openai-completions");
	assert.equal(model.baseUrl, "https://api.test/v1");
	assert.equal(model.contextWindow, 500000);
	assert.equal(model.maxTokens, 8192);
	assert.deepEqual(model.input, ["text", "image"]);
	assert.deepEqual(model.thinkingLevelMap, { off: "none", low: "low", high: "high", max: "max" });
	assert.equal(model.compat.supportsDeveloperRole, false);
	assert.equal(model.compat.requiresReasoningContentOnAssistantMessages, true);
});

test("toPiContext converts system, text, image, tool calls and tool results", () => {
	const imageBytes = Buffer.from([1, 2, 3]);
	const images = new Map([["img-1", { data: imageBytes, mediaType: "image/png" }]]);
	const context = toPiContext({
		api: "openai-completions",
		provider: "opendesign-go-cn",
		images,
		options: {
			model: "m1",
			system: "Base system",
			tools: [{ name: "ls", description: "List", parameters: { type: "object" } }],
			messages: [
				{ role: "system", content: [{ type: "text", text: "Extra" }] },
				{ role: "user", content: [{ type: "text", text: "Hi" }, { type: "image", attachment: { attachmentId: "img-1" } }] },
				{ role: "assistant", content: [{ type: "reasoning", text: "think" }, { type: "tool-call", id: "call-1", name: "ls", arguments: '{"dir":"."}' }] },
				{ role: "tool", toolCallId: "call-1", isError: false, content: [{ type: "text", text: "ok" }] }
			]
		}
	});
	assert.equal(context.systemPrompt, "Base system\n\nExtra");
	assert.equal(context.tools.length, 1);
	assert.equal(context.messages[0].role, "user");
	assert.equal(context.messages[0].content[1].type, "image");
	assert.equal(context.messages[0].content[1].data, imageBytes.toString("base64"));
	assert.equal(context.messages[1].role, "assistant");
	assert.equal(context.messages[1].content[0].thinking, "think");
	assert.deepEqual(context.messages[1].content[1].arguments, { dir: "." });
	assert.equal(context.messages[2].role, "toolResult");
	assert.equal(context.messages[2].toolName, "ls");
});

test("mapUsage and mapStopReason map usage, stop reasons and error codes", () => {
	assert.deepEqual(mapUsage({ input: 10, output: 5, cacheRead: 3, cacheWrite: 2 }), {
		inputTokens: 10, outputTokens: 5, cacheReadTokens: 3, cacheWriteTokens: 2
	});
	assert.deepEqual(mapStopReason({ stopReason: "stop", content: [{ type: "text", text: "a" }] }, 1000), { kind: "stop" });
	assert.deepEqual(mapStopReason({ stopReason: "length" }, 1000), { kind: "max-tokens" });
	assert.deepEqual(mapStopReason({ stopReason: "toolUse" }, 1000), { kind: "tool-calls" });
	const err = mapStopReason({ stopReason: "error", errorMessage: "HTTP 429 rate limit" }, 1000);
	assert.equal(err.kind, "error");
	assert.equal(err.failure.code, "RATE_LIMIT");
});

test("streamVia translates pi-ai events into DSH stream chunks", async () => {
	const events = [
		{ type: "start" },
		{ type: "text_start", contentIndex: 0 },
		{ type: "text_delta", contentIndex: 0, delta: "Hello" },
		{ type: "text_end", contentIndex: 0, content: "Hello" },
		{ type: "toolcall_start", contentIndex: 1, partial: { content: [null, { type: "toolCall", id: "tc1", name: "read" }] } },
		{ type: "toolcall_delta", contentIndex: 1, delta: '{"path":"a"}' },
		{ type: "toolcall_end", contentIndex: 1, toolCall: { id: "tc1", name: "read", arguments: { path: "a" } } },
		{ type: "done", message: { stopReason: "toolUse", content: [], usage: { input: 12, output: 8, cacheRead: 0, cacheWrite: 0 } } }
	];
	const streams = {
		"openai-completions": {
			streamSimple: async function* () { for (const e of events) yield e; }
		}
	};
	const chunks = [];
	for await (const chunk of streamVia({ model: { id: "m", api: "openai-completions", contextWindow: 10000 }, context: { messages: [] }, options: {}, streams })) {
		chunks.push(chunk);
	}
	assert.deepEqual(chunks.map((c) => c.type), ["block-start", "text-delta", "block-end", "block-start", "tool-call-delta", "block-end", "usage", "finish"]);
	assert.deepEqual(chunks[4], { type: "tool-call-delta", index: 1, id: "tc1", name: "read", argumentsDelta: '{"path":"a"}' });
	assert.deepEqual(chunks[5].block, { type: "tool-call", id: "tc1", name: "read", arguments: '{"path":"a"}' });
	assert.deepEqual(chunks[7].reason, { kind: "tool-calls" });
	assert.deepEqual([...SUPPORTED_PROTOCOLS].sort(), ["anthropic-messages", "openai-completions", "openai-responses"].sort());
});

const DSML_SAMPLE = [
	"<｜｜DSML｜｜ calls>",
	'  <｜｜DSML｜｜ invoke name="bash">',
	'    <｜｜DSML｜｜ parameter name="description" string="true">List files &amp; more</｜｜DSML｜｜ parameter>',
	'    <｜｜DSML｜｜ parameter name="command" string="true">ls</｜｜DSML｜｜ parameter>',
	'    <｜｜DSML｜｜ parameter name="timeoutMs" string="false">30000</｜｜DSML｜｜ parameter>',
	'    <｜｜DSML｜｜ parameter name="options" string="false">{"all":true}</｜｜DSML｜｜ parameter>',
	"  </｜｜DSML｜｜ invoke>",
	'  <｜｜DSML｜｜ invoke name="read">',
	'    <｜｜DSML｜｜ parameter name="path" string="true">a.txt</｜｜DSML｜｜ parameter>',
	"  </｜｜DSML｜｜ invoke>",
	"</｜｜DSML｜｜ calls>"
].join("\n");

test("parseDsmlToolCalls extracts complete DeepSeek DSML tool calls from text", () => {
	const parsed = parseDsmlToolCalls(DSML_SAMPLE);
	assert.deepEqual(parsed, {
		calls: [
			{
				name: "bash",
				arguments: { description: "List files & more", command: "ls", timeoutMs: 30000, options: { all: true } }
			},
			{ name: "read", arguments: { path: "a.txt" } }
		]
	});
	assert.equal(parseDsmlToolCalls('<｜｜DSML｜｜ calls><｜｜DSML｜｜ invoke name="bash"><｜｜DSML｜｜ parameter name="command" string="true">ls'), null);
	assert.equal(parseDsmlToolCalls("ordinary text"), null);
});

test("streamVia converts raw DSML text into tool calls without leaking markup", async () => {
	const parts = [];
	for (let offset = 0; offset < DSML_SAMPLE.length; offset += 23) parts.push(DSML_SAMPLE.slice(offset, offset + 23));
	const events = [
		{ type: "start" },
		{ type: "thinking_start", contentIndex: 0 },
		{ type: "thinking_delta", contentIndex: 0, delta: "plan" },
		{ type: "thinking_end", contentIndex: 0, content: "plan" },
		{ type: "text_start", contentIndex: 1 },
		...parts.map((delta) => ({ type: "text_delta", contentIndex: 1, delta })),
		{ type: "text_end", contentIndex: 1, content: DSML_SAMPLE },
		{
			type: "done",
			message: {
				stopReason: "stop",
				content: [{ type: "thinking", thinking: "plan" }, { type: "text", text: DSML_SAMPLE }],
				usage: { input: 12, output: 34, cacheRead: 0, cacheWrite: 0 }
			}
		}
	];
	const streams = {
		"openai-completions": {
			streamSimple: async function* () { for (const event of events) yield event; }
		}
	};
	const chunks = [];
	for await (const chunk of streamVia({ model: { id: "deepseek-v4.1-flash-1214", api: "openai-completions", contextWindow: 10000 }, context: { messages: [] }, options: {}, streams })) {
		chunks.push(chunk);
	}
	assert.equal(chunks.some((chunk) => chunk.type === "text-delta" || chunk.block?.type === "text"), false);
	const starts = chunks.filter((chunk) => chunk.type === "block-start" && chunk.blockType === "tool-call");
	const deltas = chunks.filter((chunk) => chunk.type === "tool-call-delta");
	const ends = chunks.filter((chunk) => chunk.type === "block-end" && chunk.block.type === "tool-call");
	assert.equal(starts.length, 2);
	assert.equal(deltas.length, 2);
	assert.equal(ends.length, 2);
	assert.equal(deltas[0].name, "bash");
	assert.deepEqual(JSON.parse(deltas[0].argumentsDelta), {
		description: "List files & more",
		command: "ls",
		timeoutMs: 30000,
		options: { all: true }
	});
	assert.equal(deltas[1].name, "read");
	assert.deepEqual(JSON.parse(deltas[1].argumentsDelta), { path: "a.txt" });
	assert.match(deltas[0].id, /^dsml-/);
	assert.notEqual(deltas[0].id, deltas[1].id);
	for (const end of ends) {
		const delta = deltas.find((item) => item.index === end.index);
		assert.deepEqual(end.block, { type: "tool-call", id: delta.id, name: delta.name, arguments: delta.argumentsDelta });
	}
	assert.ok(chunks.some((chunk) => chunk.type === "reasoning-delta" && chunk.text === "plan"));
	assert.deepEqual(chunks.at(-1), { type: "finish", reason: { kind: "tool-calls" } });
});

test("streamVia keeps ordinary angle-bracket text and malformed DSML as text", async () => {
	const run = async (deltas) => {
		const full = deltas.join("");
		const events = [
			{ type: "text_start", contentIndex: 0 },
			...deltas.map((delta) => ({ type: "text_delta", contentIndex: 0, delta })),
			{ type: "text_end", contentIndex: 0, content: full },
			{ type: "done", message: { stopReason: "stop", content: [{ type: "text", text: full }], usage: {} } }
		];
		const streams = { "openai-completions": { streamSimple: async function* () { for (const event of events) yield event; } } };
		const chunks = [];
		for await (const chunk of streamVia({ model: { id: "m", api: "openai-completions", contextWindow: 10000 }, context: { messages: [] }, options: {}, streams })) chunks.push(chunk);
		return chunks;
	};
	const normal = await run(["<", "html>"]);
	assert.equal(normal.filter((chunk) => chunk.type === "text-delta").map((chunk) => chunk.text).join(""), "<html>");
	assert.deepEqual(normal.at(-1), { type: "finish", reason: { kind: "stop" } });
	const malformed = await run(["<｜｜DSML｜｜ calls>", "<｜｜DSML｜｜ invoke name=\"bash\">", "<｜｜DSML｜｜ parameter name=\"command\" string=\"true\">ls"]);
	assert.equal(malformed.filter((chunk) => chunk.type === "text-delta").map((chunk) => chunk.text).join(""), '<｜｜DSML｜｜ calls><｜｜DSML｜｜ invoke name="bash"><｜｜DSML｜｜ parameter name="command" string="true">ls');
	assert.equal(malformed.some((chunk) => chunk.type === "tool-call-delta"), false);
	assert.deepEqual(malformed.at(-1), { type: "finish", reason: { kind: "stop" } });
});

test("image helpers scale, detect images and prepare base64-safe buffers", async () => {
	const target = imageRequestTarget({}, 4096, 2048);
	assert.equal(target.width, 2048);
	assert.equal(target.height, 1024);
	assert.equal(messageHasImages([{ role: "user", content: [{ type: "text", text: "a" }, { type: "image", attachment: { attachmentId: "i1" } }] }]), true);
	assert.equal(messageHasImages([{ role: "user", content: [{ type: "image", offloaded: true }] }]), false);
	const attachments = {
		readImageRequest: async (ref) => ({ data: new Uint8Array(1024), mediaType: "image/png", width: ref.width, height: ref.height })
	};
	const imgs = await prepareImages({ messages: [{ role: "user", content: [{ type: "image", attachment: { attachmentId: "i1", width: 100, height: 50 } }] }] }, attachments, true);
	assert.equal(imgs.get("i1").data.byteLength, 1024);
	await assert.rejects(prepareImages({ messages: [{ role: "user", content: [{ type: "image", attachment: { attachmentId: "i1", width: 100, height: 50 } }] }] }, attachments, true, { maxRequestBytes: 10 }), (err) => err instanceof LlmError && err.failure.code === "IMAGE_OFFLOAD_REQUIRED");
});

test("retry policy and credential validation behave consistently", () => {
	assert.equal(buildRetryPolicy(5, ["X"]).maxRetries, 5);
	assert.equal(buildRetryPolicy(-1).maxRetries, 3);
	assert.ok(buildRetryPolicy(3).retryableCodes.includes("X") === false);
	assert.equal(assertUsableApiKey("  abc123  ", "pkg", "REF"), "abc123");
	assert.throws(() => assertUsableApiKey("   ", "pkg", "REF"), (err) => err instanceof LlmError && err.failure.code === "INVALID_CREDENTIAL");
});

test("host helpers guard mutations, parse JSON and limit concurrency", async () => {
	assert.doesNotThrow(() => assertMutationRequest({ method: "POST", headers: { "sec-fetch-site": "same-origin", "content-type": "application/json" } }));
	assert.throws(() => assertMutationRequest({ method: "GET", headers: {} }), /use POST/);
	assert.throws(() => assertMutationRequest({ method: "POST", headers: { "sec-fetch-site": "cross-site" } }), /cross-site/);

	const req = new EventEmitter();
	const bodyPromise = readJsonBody(req);
	req.emit("data", Buffer.from('{"a":'));
	req.emit("data", Buffer.from("1}"));
	req.emit("end");
	assert.deepEqual(await bodyPromise, { a: 1 });

	const headers = [];
	jsonResponse({ setHeader: (k, v) => headers.push([k, v]) });
	assert.equal(headers.length, 2);
	assert.equal(wireBase("https://x.test/v1/"), "https://x.test/v1");

	let active = 0;
	let maxActive = 0;
	const results = await mapLimit([1, 2, 3, 4], 2, async (n) => {
		active += 1;
		maxActive = Math.max(maxActive, active);
		await new Promise((r) => setTimeout(r, 5));
		active -= 1;
		return n * 10;
	});
	assert.deepEqual(results, [10, 20, 30, 40]);
	assert.ok(maxActive <= 2);
});

test("credentials and settings binding resolve through DSH services", async () => {
	const store = new Map([["KEY", "secret-value"]]);
	const ctx = {
		get(name) {
			if (name === "credentials") return { resolve: async (ref) => ({ value: store.get(ref) }) };
			if (name === "configEditor") {
				return { edit: async (_entry, fn) => { saved = fn({ region: "cn" }); } };
			}
			return undefined;
		},
		settings: {},
		fiber: { entry: { options: { id: "dsh-opendesign-connect" } } }
	};
	let saved = null;
	assert.equal(await resolveCredential(ctx, "KEY"), "secret-value");
	assert.equal(await requireCredential(ctx, "KEY"), "secret-value");
	await assert.rejects(requireCredential(ctx, "MISSING"), (err) => err instanceof LlmError && err.failure.code === "MISSING_CREDENTIAL");

	const binding = createSettingsBinding(ctx, {
		ns: "dsh-opendesign-connect",
		rawConfig: { region: "cn" },
		Config: (raw) => ({ ...raw, validated: true })
	});
	assert.equal(binding.resolved().region, "cn");
	const updated = await binding.updateOwnConfig({ region: "inter" });
	assert.equal(saved.region, "inter");
	assert.equal(updated.region, "inter");
	assert.equal(updated.validated, true);
});

test("OpenDesignAdapter lists and resolves models over local compat and wire modules", async () => {
	const adapter = new OpenDesignAdapter({
		options: () => ({
			enabled: true,
			providerRoute: "opendesign-go-cn",
			modelSource: "catalog",
			models: [{ id: "m1", enabled: true, efforts: ["low", "high"], reasoning: true, api: "openai-completions", contextWindow: 10000, maxTokens: 2048, defaultEffort: "low" }],
			defaultApi: "openai-completions",
			defaultContextWindow: 1000000,
			defaultMaxTokens: 32768
		}),
		resolveApiKey: async () => "key",
		metadata: () => new Map(),
		liveIds: () => ["m1"]
	});
	const models = await adapter.listModels("opendesign-go-cn");
	assert.deepEqual(models, [{ provider: "opendesign-go-cn", id: "m1", name: "m1" }]);
	const info = await adapter.resolveModel("opendesign-go-cn", "m1");
	assert.equal(info.id, "m1");
	assert.deepEqual(info.reasoning.efforts.map((e) => e.id), ["off", "low", "high"]);
	assert.equal(info.reasoning.defaultEffort, "low");
});
