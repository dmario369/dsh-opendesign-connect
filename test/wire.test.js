import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";

import { OpenDesignAdapter, omitMaxTokensFields } from "../lib/adapter.js";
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
import { SUPPORTED_PROTOCOLS, endpointFor, mapStopReason, mapUsage, streamVia, toPiContext, toPiModel } from "../lib/pi-wire.js";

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

test("streamVia passes ordinary text through unchanged", async () => {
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
});

test("streamVia forwards system prompt and tools through pi-ai openai-completions HTTP body", async () => {
	const model = toPiModel({
		id: "deepseek-v4.1-flash",
		resolved: { name: "DeepSeek", api: "openai-completions", reasoning: true, offWire: "none", efforts: ["low", "high", "max"], contextWindow: 500000, maxTokens: 8192 },
		baseURL: "https://api.opendesign.cn/v1",
		provider: "opendesign-go-cn"
	});
	const context = toPiContext({
		options: {
			system: "You are a tool-using coding agent.",
			tools: [{ name: "bash", description: "Run a shell command", parameters: { type: "object", properties: { command: { type: "string" } }, required: ["command"] } }],
			messages: [{ role: "user", content: [{ type: "text", text: "List files" }] }]
		},
		images: new Map(),
		api: "openai-completions",
		provider: "opendesign-go-cn"
	});
	let captured = null;
	const fakeFetch = async (input, init) => {
		let body = init?.body;
		if (!body && input && typeof input.text === "function") body = await input.text();
		captured = typeof body === "string" ? JSON.parse(body) : body;
		const sse = [
			`data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta: { content: "ok" }, finish_reason: null }] })}`,
			`data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}`,
			"data: [DONE]",
			""
		].join("\n\n");
		return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
	};
	const chunks = [];
	for await (const chunk of streamVia({ model, context, options: { apiKey: "test-key", maxTokens: 1024, fetch: fakeFetch } })) chunks.push(chunk);
	assert.equal(captured.tools?.length, 1);
	assert.equal(captured.tools[0].function.name, "bash");
	assert.equal(captured.messages?.[0]?.role, "system");
	assert.ok(String(captured.messages[0].content).includes("You are a tool-using coding agent."));
	assert.ok(chunks.some((chunk) => chunk.type === "text-delta" && chunk.text === "ok"));
	assert.equal(chunks.at(-1).reason.kind, "stop");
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
			defaultContextWindow: 1000000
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

test("requests carry max_tokens only when explicitly supplied by the caller", async () => {
	const modelId = "deepseek-v4.1-flash-1214";
	const runRequest = async ({ extraConfig = {}, entryPatch = {}, callPatch = {}, catalogRows = [] } = {}) => {
		const bodies = [];
		const originalFetch = globalThis.fetch;
		globalThis.fetch = async (input, init) => {
			let raw = init?.body;
			if (!raw && input && typeof input.text === "function") raw = await input.text();
			bodies.push(JSON.parse(String(raw)));
			const sse = [
				`data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta: { content: "ok" }, finish_reason: null }] })}`,
				`data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}`,
				"data: [DONE]",
				""
			].join("\n\n");
			return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
		};
		try {
			const adapter = new OpenDesignAdapter({
				options: () => ({
					enabled: true,
					providerRoute: "opendesign-go-cn",
					modelSource: "selected",
					baseURL: "https://api.opendesign.cn/v1",
					models: [{
						id: modelId,
						enabled: true,
						api: "openai-completions",
						reasoning: true,
						efforts: ["low", "medium", "high", "max"],
						offWire: "none",
						contextWindow: 1048000,
						maxTokens: 393216,
						...entryPatch
					}],
					defaultApi: "openai-completions",
					defaultContextWindow: 1048576,
					streamTimeoutMs: 15000,
					...extraConfig
				}),
				resolveApiKey: async () => "test-key",
				metadata: () => new Map(catalogRows.map((row) => [row.id, row])),
				liveIds: () => [modelId]
			});
			const info = await adapter.resolveModel("opendesign-go-cn", modelId);
			// Mirror DSH LlmRuntime: apply the model's default effort unless the call names one.
			const requestOptions = {
				provider: "opendesign-go-cn",
				model: modelId,
				messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
				...(info.reasoning?.defaultEffort !== undefined ? { reasoningEffort: info.reasoning.defaultEffort } : {}),
				...callPatch
			};
			const chunks = [];
			for await (const chunk of adapter.stream(requestOptions)) chunks.push(chunk);
			return { info, body: bodies[0] ?? null };
		} finally {
			globalThis.fetch = originalFetch;
		}
	};

	// Default reasoning effort picks the highest level (max here), and no max_tokens is sent.
	const defaults = await runRequest();
	assert.equal(defaults.info.reasoning.defaultEffort, "max");
	assert.equal(defaults.body.reasoning_effort, "max");
	assert.equal("max_completion_tokens" in defaults.body, false);
	assert.equal("max_tokens" in defaults.body, false);

	// Effort default follows max > xhigh > high.
	for (const [efforts, expected] of [
		[["low", "xhigh", "medium"], "xhigh"],
		[["low", "high", "medium"], "high"],
	]) {
		const r = await runRequest({ entryPatch: { efforts } });
		assert.equal(r.info.reasoning.defaultEffort, expected);
		assert.equal(r.body.reasoning_effort, expected);
	}

	// An explicit caller effort is forwarded while no max_tokens cap is attached.
	const explicitMax = await runRequest({ callPatch: { reasoningEffort: "max" } });
	assert.equal(explicitMax.body.reasoning_effort, "max");
	assert.equal("max_completion_tokens" in explicitMax.body, false);

	// An explicit off request spells the entry's offWire value.
	const explicitOff = await runRequest({ callPatch: { reasoningEffort: "off" } });
	assert.equal(explicitOff.body.reasoning_effort, "none");

	// Only a caller-explicit maxTokens is forwarded.
	const callerCap = await runRequest({ callPatch: { maxTokens: 4096 } });
	assert.equal(callerCap.body.max_completion_tokens, 4096);

	// Model entry and catalog capacity fields stay out of the request payload.
	const withEntryCapacity = await runRequest({ entryPatch: { maxTokens: 32000 } });
	assert.equal("max_completion_tokens" in withEntryCapacity.body, false);
	const withCatalogCapacity = await runRequest({
		entryPatch: { maxTokens: undefined },
		catalogRows: [{ id: modelId, maxTokens: 32000 }]
	});
	assert.equal("max_completion_tokens" in withCatalogCapacity.body, false);

	// Responses and legacy field spellings are stripped by the payload hook too.
	const stripped = omitMaxTokensFields({ model: "m", max_output_tokens: 1000, max_tokens: 1000, max_completion_tokens: 1000, stream: true });
	assert.deepEqual(stripped, { model: "m", stream: true });
});
