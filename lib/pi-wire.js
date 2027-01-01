// @ts-check
/**
 * Wire layer over the DSH-bundled `pi-ai` library: protocol dispatch, DSH ⇄ pi-ai
 * message conversion, thinking levels and unified error classification.
 *
 * @module dsh-opendesign-connect/pi-wire
 */

import { isContextOverflow } from "@earendil-works/pi-ai";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { openAIResponsesApi } from "@earendil-works/pi-ai/api/openai-responses.lazy";
import { randomUUID } from "node:crypto";
import {
	CONTEXT_WINDOW_EXCEEDED_CODE,
	EMPTY_RESPONSE_CODE,
	LlmError,
	QUOTA_EXCEEDED_CODE,
	ToolCallId,
	isContextWindowExceededError,
	isQuotaExceededError
} from "./compat.js";

/** @type {Record<string, { streamSimple: (model: any, context: any, options: any) => AsyncIterable<any> }>} */
const STREAMS = {
	"anthropic-messages": anthropicMessagesApi(),
	"openai-completions": openAICompletionsApi(),
	"openai-responses": openAIResponsesApi()
};

export const SUPPORTED_PROTOCOLS = Object.freeze(Object.keys(STREAMS));

const NO_COST = Object.freeze({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 });

/** DeepSeek DSML tool-call opener spellings emitted by some gateways as text. */
const DSML_PREFIXES = Object.freeze([
	"<｜｜dsml｜｜",
	"<||dsml||",
	"<｜dsml｜",
	"<|dsml|",
	"＜｜｜dsml｜｜",
	"＜||dsml||",
	"＜｜dsml｜",
	"＜|dsml|"
]);
const DSML_TAG_SOURCE = String.raw`[<＜]\s*([/／]?)\s*(?:｜+|\|+)\s*DSML\s*(?:｜+|\|+)\s*([A-Za-z_][A-Za-z0-9_.-]*)((?:"[^"]*"|'[^']*'|[^>＞])*)[>＞]`;

/** @param {string} value */
function decodeXmlEntities(value) {
	return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, code) => {
		switch (code.toLowerCase()) {
			case "amp": return "&";
			case "lt": return "<";
			case "gt": return ">";
			case "quot": return "\"";
			case "apos": return "'";
			default:
				if (code[0] === "#") {
					const parsed = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
					if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 0x10ffff) {
						try { return String.fromCodePoint(parsed); } catch { return match; }
					}
				}
				return match;
		}
	});
}

/** @param {string} source */
function parseDsmlAttributes(source) {
	/** @type {Record<string, string>} */
	const attributes = {};
	const pattern = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
	let match;
	while ((match = pattern.exec(source)) !== null) {
		attributes[match[1].toLowerCase()] = decodeXmlEntities(match[2] ?? match[3] ?? match[4] ?? "");
	}
	return attributes;
}

/** @param {string} raw @param {Record<string, string>} attributes */
function decodeDsmlParameter(raw, attributes) {
	const decoded = decodeXmlEntities(raw);
	if (attributes.string !== undefined && attributes.string.toLowerCase() === "false") {
		const trimmed = decoded.trim();
		try { return JSON.parse(trimmed); } catch { return decoded; }
	}
	return decoded;
}

/**
 * Parse complete DeepSeek DSML tool calls that leaked into assistant text.
 * Incomplete or malformed blocks are left untouched so the caller can fall
 * back to the original text.
 *
 * @param {string} text
 * @returns {{ calls: Array<{ name: string, arguments: Record<string, any> }>, text?: string } | null}
 */
export function parseDsmlToolCalls(text) {
	if (typeof text !== "string" || text.length === 0) return null;
	const pattern = new RegExp(DSML_TAG_SOURCE, "gi");
	/** @type {Array<{ name: string, arguments: Record<string, any> }>} */
	const calls = [];
	/** @type {Array<[number, number]>} */
	const removeSpans = [];
	/** @type {Array<{ start: number, end: number }>} */
	const wrappers = [];
	let wrapper = null;
	let invoke = null;
	let parameter = null;
	let match;
	while ((match = pattern.exec(text)) !== null) {
		const closing = match[1].length > 0;
		const tag = match[2].toLowerCase();
		const attributes = parseDsmlAttributes(match[3] ?? "");
		const tagEnd = pattern.lastIndex;
		if (closing) {
			if (tag === "calls") {
				if (wrapper !== null) {
					wrapper.end = tagEnd;
					wrapper = null;
				}
			} else if (tag === "invoke") {
				if (invoke !== null) {
					if (invoke.name.length > 0) calls.push({ name: invoke.name, arguments: invoke.arguments });
					if (invoke.spanStart >= 0) removeSpans.push([invoke.spanStart, tagEnd]);
					invoke = null;
					parameter = null;
				}
			} else if (tag === "parameter") {
				if (invoke !== null && parameter !== null) {
					if (parameter.name.length > 0) {
						invoke.arguments[parameter.name] = decodeDsmlParameter(text.slice(parameter.contentStart, match.index), parameter.attributes);
					}
					parameter = null;
				}
			}
			continue;
		}
		if (tag === "calls") {
			if (wrapper === null) {
				wrapper = { start: match.index, end: text.length };
				wrappers.push(wrapper);
			}
		} else if (tag === "invoke") {
			invoke = {
				name: attributes.name ?? "",
				arguments: {},
				spanStart: wrapper === null ? match.index : -1
			};
			parameter = null;
		} else if (tag === "parameter") {
			if (invoke !== null && typeof attributes.name === "string") {
				parameter = { name: attributes.name, attributes, contentStart: tagEnd };
			}
		}
	}
	if (calls.length === 0) return null;
	for (const block of wrappers) removeSpans.push([block.start, block.end]);
	removeSpans.sort((left, right) => right[0] - left[0]);
	let remaining = text;
	for (const [start, end] of removeSpans) {
		if (start >= 0 && end > start) remaining = remaining.slice(0, start) + remaining.slice(end);
	}
	const leftover = remaining.trim();
	return leftover.length > 0 ? { calls, text: leftover } : { calls };
}

/** @param {string} text */
function startsWithDsmlMarker(text) {
	const lower = text.replace(/^\s+/, "").toLowerCase();
	return DSML_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/** @param {string} text */
function couldBeDsmlMarker(text) {
	const lower = text.replace(/^\s+/, "").toLowerCase();
	if (lower.length === 0) return true;
	return DSML_PREFIXES.some((prefix) => prefix.startsWith(lower));
}

/**
 * Normalize `Model.baseUrl` for one wire protocol.
 * @param {string} baseURL
 * @param {string} api
 */
export function endpointFor(baseURL, api) {
	const base = String(baseURL ?? "").replace(/\/+$/, "");
	if (api === "anthropic-messages") return base.replace(/\/v\d+$/, "");
	return /\/v\d+$/.test(base) ? base : `${base}/v1`;
}

/**
 * Build a `pi-ai` model descriptor from a resolved catalog entry.
 * @param {{ id: string, resolved: Record<string, any>, baseURL: string, provider: string, defaultContextWindow?: number }} input
 */
export function toPiModel({ id, resolved, baseURL, provider, defaultContextWindow = 1048576 }) {
	const efforts = Array.isArray(resolved.efforts) ? resolved.efforts : [];
	/** @type {Record<string, string|null>} */
	const thinkingLevelMap = {};
	if (resolved.reasoning === true && efforts.length > 0) {
		thinkingLevelMap.off = resolved.offWire ?? null;
		for (const level of efforts) thinkingLevelMap[level] = level;
	}
	const openAIWire = resolved.api === "openai-completions" || resolved.api === "openai-responses";
	const compat = openAIWire
		? {
			supportsDeveloperRole: false,
			...(resolved.api === "openai-completions" && /deepseek/i.test(id) ? { requiresReasoningContentOnAssistantMessages: true } : {})
		}
		: undefined;
	return {
		id,
		name: resolved.name ?? id,
		api: resolved.api,
		provider,
		baseUrl: endpointFor(baseURL, resolved.api),
		reasoning: resolved.reasoning === true,
		...(compat !== undefined ? { compat } : {}),
		...(Object.keys(thinkingLevelMap).length > 0 ? { thinkingLevelMap } : {}),
		input: Array.isArray(resolved.input) && resolved.input.length > 0 ? [...resolved.input] : ["text"],
		cost: NO_COST,
		contextWindow: resolved.contextWindow ?? defaultContextWindow,
		maxTokens: resolved.maxTokens ?? 32768
	};
}

/**
 * Convert a DSH conversation (`GenerateOptions`) into a `pi-ai` `Context`.
 * @param {{ options: any, images: Map<string, { data: Uint8Array, mediaType: string }>, api?: string, provider?: string }} input
 */
export function toPiContext({ options, images, api, provider = "dsh-opendesign-connect" }) {
	/** @type {any[]} */
	const messages = [];
	/** @type {Map<string, string>} */
	const toolNames = new Map();

	const contentOf = (/** @type {readonly any[]} */ blocks) => {
		/** @type {any[]} */
		const parts = [];
		for (const block of blocks) {
			if (block.type === "text") {
				if (block.text.length > 0) parts.push({ type: "text", text: block.text });
			} else if (block.type === "image") {
				if (block.offloaded === true) continue;
				const version = images.get(block.attachment.attachmentId);
				if (version === undefined) continue;
				parts.push({ type: "image", data: Buffer.from(version.data).toString("base64"), mimeType: version.mediaType });
			}
		}
		return parts;
	};

	for (const message of options.messages) {
		if (message.role === "system") continue;
		if (message.role === "tool") {
			const result = /** @type {any} */ (message);
			messages.push({
				role: "toolResult",
				toolCallId: result.toolCallId,
				toolName: toolNames.get(String(result.toolCallId)) ?? "",
				content: contentOf(result.content ?? []),
				isError: result.isError === true,
				timestamp: Date.now()
			});
			continue;
		}
		if (message.role === "user") {
			if (/** @type {any} */ (message.source)?.kind === "tool") {
				const result = /** @type {any} */ (message).content[0];
				messages.push({
					role: "toolResult",
					toolCallId: result.toolCallId,
					toolName: toolNames.get(String(result.toolCallId)) ?? "",
					content: contentOf(result.content ?? []),
					isError: result.isError === true,
					timestamp: Date.now()
				});
				continue;
			}
			const parts = contentOf(message.content);
			if (parts.length === 0) continue;
			messages.push({
				role: "user",
				content: parts.every((part) => part.type === "text") ? parts.map((part) => part.text).join("") : parts,
				timestamp: Date.now()
			});
			continue;
		}
		/** @type {any[]} */
		const parts = [];
		for (const block of message.content) {
			if (block.type === "text") {
				if (block.text.length > 0) parts.push({ type: "text", text: block.text });
			} else if (block.type === "tool-call") {
				toolNames.set(String(block.id), block.name);
				let args = {};
				try { args = JSON.parse(block.arguments); } catch { args = {}; }
				parts.push({ type: "toolCall", id: block.id, name: block.name, arguments: args });
			} else if (block.type === "reasoning" && api === "openai-completions") {
				if (block.text.length > 0) parts.push({ type: "thinking", thinking: block.text, thinkingSignature: "reasoning_content" });
			}
		}
		if (parts.length === 0) continue;
		messages.push({
			role: "assistant",
			content: parts,
			api: api ?? "openai-completions",
			provider,
			model: options.model,
			usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: NO_COST },
			stopReason: "stop",
			timestamp: Date.now()
		});
	}

	/** @type {string[]} */
	const systemParts = [];
	if (typeof options.system === "string" && options.system.length > 0) systemParts.push(options.system);
	for (const message of options.messages) {
		if (message.role !== "system") continue;
		const text = message.content.filter((/** @type {any} */ block) => block.type === "text").map((/** @type {any} */ block) => block.text).join("");
		if (text.length > 0) systemParts.push(text);
	}

	return {
		...(systemParts.length > 0 ? { systemPrompt: systemParts.join("\n\n") } : {}),
		messages,
		...(Array.isArray(options.tools) && options.tools.length > 0
			? { tools: options.tools.map((tool) => ({ name: tool.name, description: tool.description, parameters: tool.parameters })) }
			: {})
	};
}

/**
 * Map `pi-ai` token counters to DSH `TokenUsage`.
 * @param {any} usage
 */
export function mapUsage(usage) {
	return {
		inputTokens: usage?.input ?? 0,
		outputTokens: usage?.output ?? 0,
		...(typeof usage?.totalTokens === "number" ? { totalTokens: usage.totalTokens } : {}),
		...(usage?.cacheRead > 0 ? { cacheReadTokens: usage.cacheRead } : {}),
		...(usage?.cacheWrite > 0 ? { cacheWriteTokens: usage.cacheWrite } : {})
	};
}

/**
 * Classify one `pi-ai` error message into a DSH failure code.
 * @param {string} message
 * @param {ReadonlyArray<{ pattern: RegExp, code: string }>} [extraRules]
 */
export function classifyPiAiError(message, extraRules = []) {
	for (const rule of extraRules) {
		if (rule.pattern.test(message)) return rule.code;
	}
	if (/DataPolicyError|requires explicit opt in/i.test(message)) return "DATA_POLICY";
	if (/upgrade_required|MODEL_NOT_IN_PLAN|permission_error|not (?:in|available on) (?:your|the) plan/i.test(message)) return "FORBIDDEN";
	if (/missing_api_key|missing or invalid authorization|invalid '?authorization'? header or token/i.test(message)) return "AUTH";
	if (/\b401\b/.test(message)) return "AUTH";
	if (/invalid.?api.?key|incorrect api key|authentication_error|autherror|unauthor/i.test(message)) return "AUTH";
	if (/\b403\b|forbidden/i.test(message)) return "FORBIDDEN";
	if (/\b402\b|insufficient (?:credits|balance)|credit(?:s)? (?:exhausted|insufficient)/i.test(message)) return QUOTA_EXCEEDED_CODE;
	if (isQuotaExceededError(message)) return QUOTA_EXCEEDED_CODE;
	if (/\b429\b|rate.?limit/i.test(message)) return "RATE_LIMIT";
	if (/\b413\b|failed to buffer the request body:\s*length limit exceeded|payload too large|request body too large/i.test(message)) return "INVALID_REQUEST";
	if (/\b400\b|invalid.?request|invalid.?parameter/i.test(message)) return "INVALID_REQUEST";
	if (/\b5\d\d\b/.test(message)) return "SERVER";
	if (/\btime(?:d)?\s*out\b|timeout/i.test(message)) return "TIMEOUT";
	if (/stream ended (?:before|without)\b/i.test(message)) return "TRANSPORT";
	if (/\b(?:network|connection|socket|fetch)\b|\bECONN[A-Z]+\b/i.test(message)
		|| /\b(?:other side closed|HTTP2 request did not get a response|WebSocket closed unexpectedly)\b/i.test(message)
		|| /\bterminated\b|premature close/i.test(message)) return "TRANSPORT";
	return "PI_AI_ERROR";
}

/**
 * Map a `pi-ai` terminal assistant message to a DSH finish reason.
 * @param {any} message
 * @param {number} contextWindow
 * @param {{ classifyError?: (message: string) => string, formatErrorMessage?: (message: string) => string }} [opts]
 */
export function mapStopReason(message, contextWindow, { classifyError = classifyPiAiError, formatErrorMessage } = {}) {
	const errorMessage = String(message?.errorMessage ?? "");
	let usageOverflow = false;
	try { usageOverflow = isContextOverflow(message, contextWindow); } catch { usageOverflow = false; }
	if (usageOverflow || (message?.stopReason === "error" && isContextWindowExceededError(errorMessage))) {
		return {
			kind: "error",
			failure: {
				message: message?.errorMessage ?? `context window exceeded for model "${message?.model}"`,
				code: CONTEXT_WINDOW_EXCEEDED_CODE
			}
		};
	}
	const formatMessage = (/** @type {string} */ text) => (typeof formatErrorMessage === "function" ? formatErrorMessage(text) : text);
	switch (message?.stopReason) {
		case "stop":
			return Array.isArray(message.content) && message.content.length === 0
				? { kind: "error", failure: { message: `model "${message.model}" returned a completed response with no content`, code: EMPTY_RESPONSE_CODE } }
				: { kind: "stop" };
		case "length": return { kind: "max-tokens" };
		case "toolUse": return { kind: "tool-calls" };
		case "aborted": return { kind: "aborted", failure: { message: message.errorMessage ?? "stream aborted", code: "ABORTED" } };
		case "pending": return { kind: "error", failure: { message: `stream for model "${message?.model}" ended pending`, code: "PI_AI_ERROR" } };
		case "deferred": return { kind: "error", failure: { message: `deferred response for model "${message?.model}" is not supported`, code: "PI_AI_ERROR" } };
		case "error": return { kind: "error", failure: { message: formatMessage(errorMessage || "provider stream failed"), code: classifyError(errorMessage) } };
		default:
			return {
				kind: "error",
				failure: { message: formatMessage(errorMessage || `stopped: ${String(message?.stopReason)}`), code: classifyError(errorMessage) }
			};
	}
}

/**
 * Drive one model call through `pi-ai` and translate events into DSH stream chunks.
 * @param {{ model: any, context: any, options: any, classifyError?: (message: string) => string, formatErrorMessage?: (message: string) => string, streams?: typeof STREAMS }} input
 */
export async function* streamVia({ model, context, options, classifyError, formatErrorMessage, streams = STREAMS }) {
	const apiStreams = streams[model.api];
	if (apiStreams === undefined) {
		throw new LlmError(`unsupported wire protocol "${model.api}" for model "${model.id}"`, "INVALID_REQUEST");
	}
	const events = apiStreams.streamSimple(model, context, options);
	/** @type {Map<number, { id: string, name: string }>} */
	const toolIds = new Map();
	const stopOpts = { classifyError, formatErrorMessage };
	/** @type {Map<number, { index: number, mode: "undecided"|"text"|"dsml", buffer: string, text: string, started: boolean, ended: boolean }>} */
	const textStates = new Map();
	let synthesizedCalls = 0;
	let syntheticIndex = 100000;
	const ensureTextState = (/** @type {number} */ index) => {
		let state = textStates.get(index);
		if (state === undefined) {
			state = { index, mode: "undecided", buffer: "", text: "", started: false, ended: false };
			textStates.set(index, state);
		}
		return state;
	};
	const appendTextDelta = (/** @type {number} */ index, /** @type {unknown} */ delta) => {
		const state = ensureTextState(index);
		if (state.ended || typeof delta !== "string" || delta.length === 0) return [];
		state.text += delta;
		if (state.mode === "text") return [{ type: "text-delta", index, text: delta }];
		state.buffer += delta;
		if (state.mode === "dsml") return [];
		if (startsWithDsmlMarker(state.buffer)) {
			state.mode = "dsml";
			return [];
		}
		if (couldBeDsmlMarker(state.buffer)) return [];
		state.mode = "text";
		const buffered = state.buffer;
		state.buffer = "";
		state.started = true;
		return [
			{ type: "block-start", index, blockType: "text" },
			{ type: "text-delta", index, text: buffered }
		];
	};
	const finishTextState = (/** @type {{ index: number, mode: "undecided"|"text"|"dsml", buffer: string, text: string, started: boolean, ended: boolean }} */ state, /** @type {unknown} */ content) => {
		if (state.ended) return [];
		state.ended = true;
		const full = state.text.length > 0 ? state.text : (typeof content === "string" ? content : "");
		if (state.mode === "text") {
			const chunks = [];
			if (!state.started) {
				state.started = true;
				chunks.push({ type: "block-start", index: state.index, blockType: "text" });
				if (full.length > 0) chunks.push({ type: "text-delta", index: state.index, text: full });
			}
			chunks.push({ type: "block-end", index: state.index, block: { type: "text", text: full } });
			return chunks;
		}
		if (state.mode === "dsml" || startsWithDsmlMarker(full)) {
			const parsed = parseDsmlToolCalls(full);
			if (parsed !== null) {
				const chunks = [];
				for (const call of parsed.calls) {
					const index = syntheticIndex++;
					const id = /** @type {any} */ (ToolCallId(`dsml-${randomUUID()}`));
					const args = JSON.stringify(call.arguments ?? {});
					chunks.push(
						{ type: "block-start", index, blockType: "tool-call" },
						{ type: "tool-call-delta", index, id, name: call.name, argumentsDelta: args },
						{ type: "block-end", index, block: { type: "tool-call", id, name: call.name, arguments: args } }
					);
					synthesizedCalls += 1;
				}
				if (parsed.text !== undefined && parsed.text.length > 0) {
					const index = syntheticIndex++;
					chunks.push(
						{ type: "block-start", index, blockType: "text" },
						{ type: "text-delta", index, text: parsed.text },
						{ type: "block-end", index, block: { type: "text", text: parsed.text } }
					);
				}
				return chunks;
			}
		}
		const chunks = [];
		if (!state.started) {
			state.started = true;
			chunks.push({ type: "block-start", index: state.index, blockType: "text" });
			if (full.length > 0) chunks.push({ type: "text-delta", index: state.index, text: full });
		}
		chunks.push({ type: "block-end", index: state.index, block: { type: "text", text: full } });
		return chunks;
	};
	const finishOpenTextStates = () => {
		const chunks = [];
		for (const state of textStates.values()) {
			if (!state.ended) chunks.push(...finishTextState(state, ""));
		}
		return chunks;
	};
	for await (const event of events) {
		switch (event.type) {
			case "start":
				break;
			case "text_start":
				ensureTextState(event.contentIndex);
				break;
			case "text_delta":
				for (const chunk of appendTextDelta(event.contentIndex, event.delta)) yield chunk;
				break;
			case "text_end":
				for (const chunk of finishTextState(ensureTextState(event.contentIndex), event.content)) yield chunk;
				break;
			case "thinking_start":
				yield { type: "block-start", index: event.contentIndex, blockType: "reasoning" };
				break;
			case "thinking_delta":
				yield { type: "reasoning-delta", index: event.contentIndex, text: event.delta };
				break;
			case "thinking_end":
				yield { type: "block-end", index: event.contentIndex, block: { type: "reasoning", text: event.content } };
				break;
			case "toolcall_start": {
				const partial = event.partial?.content?.[event.contentIndex];
				const known = {
					id: partial?.type === "toolCall" ? String(partial.id) : "",
					name: partial?.type === "toolCall" ? String(partial.name) : ""
				};
				toolIds.set(event.contentIndex, known);
				yield { type: "block-start", index: event.contentIndex, blockType: "tool-call" };
				break;
			}
			case "toolcall_delta": {
				const known = toolIds.get(event.contentIndex);
				yield {
					type: "tool-call-delta",
					index: event.contentIndex,
					id: /** @type {any} */ (ToolCallId(known?.id ?? "")),
					...(known?.name !== undefined && known.name.length > 0 ? { name: known.name } : {}),
					argumentsDelta: event.delta
				};
				break;
			}
			case "toolcall_end":
				yield {
					type: "block-end",
					index: event.contentIndex,
					block: {
						type: "tool-call",
						id: /** @type {any} */ (ToolCallId(String(event.toolCall.id))),
						name: String(event.toolCall.name),
						arguments: JSON.stringify(event.toolCall.arguments ?? {})
					}
				};
				break;
			case "done":
				for (const chunk of finishOpenTextStates()) yield chunk;
				yield { type: "usage", usage: mapUsage(event.message?.usage) };
				{
					const reason = mapStopReason(event.message, model.contextWindow, stopOpts);
					const toolReason = synthesizedCalls > 0 && (reason.kind === "stop" || (reason.kind === "error" && reason.failure?.code === EMPTY_RESPONSE_CODE));
					yield { type: "finish", reason: toolReason ? { kind: "tool-calls" } : reason };
				}
				return;
			case "error": {
				for (const chunk of finishOpenTextStates()) yield chunk;
				const failure = event.error ?? {};
				yield { type: "usage", usage: mapUsage(failure.usage) };
				yield {
					type: "finish",
					reason: mapStopReason(
						options?.signal?.aborted === true ? { ...failure, stopReason: "aborted" } : failure,
						model.contextWindow,
						stopOpts
					)
				};
				return;
			}
			default:
				break;
		}
	}
	throw new LlmError("pi-ai event stream ended without done/error", "STREAM_CLOSED");
}
