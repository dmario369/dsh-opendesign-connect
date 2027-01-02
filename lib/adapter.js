// @ts-check
/**
 * OpenDesign adapter implementing LlmAdapter.
 * Each route reads its station's endpoint, credentials, catalog and wire protocol from settings.
 */

import {
	LlmAdapter,
	LlmError,
	assertUsableApiKey,
	attributionHeaders
} from "./compat.js";
import {
	buildRetryPolicy,
	imageRequestTarget,
	messageHasImages,
	prepareImages
} from "./adapter-helpers.js";
import { resolveEntry, servedEntries } from "./catalog.js";
import { buildModelInfo } from "./model-info.js";
import { streamVia, toPiContext, toPiModel } from "./pi-wire.js";

/**
 * Keep output-limit fields out of an OpenAI-compatible request payload so the
 * gateway chooses the output length on its own.
 */
export function omitMaxTokensFields(payload) {
	if (payload === null || typeof payload !== "object") return payload;
	const next = { ...payload };
	delete next.max_completion_tokens;
	delete next.max_tokens;
	delete next.max_output_tokens;
	return next;
}

export class OpenDesignAdapter extends LlmAdapter {
	/**
	 * @param {object} dependencies
	 * @param {() => import("./types.js").ResolvedSettings} dependencies.options - settings snapshot thunk.
	 * @param {(refName: string) => Promise<string>} dependencies.resolveApiKey
	 * @param {() => unknown} [dependencies.resolveAttachments]
	 * @param {() => Map<string, Record<string, any>>} [dependencies.metadata] - the merged catalog.
	 * @param {() => readonly string[]} [dependencies.liveIds] - ids the gateway currently lists.
	 * @param {() => Promise<unknown>} [dependencies.loadMetadata]
	 */
	constructor({ options, resolveApiKey, resolveAttachments, metadata, liveIds, loadMetadata, providerName }) {
		super();
		this.dependencies = { options, resolveApiKey, resolveAttachments, metadata, liveIds, loadMetadata, providerName };
	}

	/** The merged catalog when the host has loaded one, else an empty map. */
	catalog() {
		return this.dependencies.metadata?.() ?? new Map();
	}

	/** The ids the gateway currently lists, in gateway order. */
	liveIds() {
		return this.dependencies.liveIds?.() ?? [];
	}

	/**
	 * The resolved entry for one model.
	 *
	 * A stored entry carries its own `api`, capacities and modalities, so it
	 * needs nothing else — that is what makes an offline deployment work. An
	 * entry lacking a protocol uses the route default (`defaultApi`), which is
	 * safe on this gateway because all three wires are served from one base.
	 * @param {string} id
	 * @param {Record<string, unknown> & { id?: string }} entry
	 * @returns {ReturnType<typeof resolveEntry> & { api: string }}
	 */
	resolvedEntry(id, entry) {
		const config = this.dependencies.options();
		const resolved = resolveEntry(id, entry, this.catalog());
		return { ...resolved, api: resolved.api ?? config.defaultApi };
	}

	/** @override */
	providerInfo(provider) {
		const configured = this.dependencies.providerName;
		const name = typeof configured === "function" ? configured() : configured;
		return { id: provider, name: name ?? "OpenDesign" };
	}

	/** @override */
	providerRetryPolicy() {
		return buildRetryPolicy(this.dependencies.options().retries, ["STREAM_CLOSED", "ABORTED"]);
	}

	/** @override */
	imageRequestTarget(_provider, _model, image) {
		return imageRequestTarget(image, image?.width, image?.height);
	}

	/** Current settings generation's resolved entries (gateway list when unset). */
	entries() {
		const config = this.dependencies.options();
		if (config.enabled === false) return [];
		return servedEntries(config.models, config.modelSource, this.liveIds())
			.map((model) => ({ id: model.id, entry: this.resolvedEntry(model.id, model) }));
	}

	/** @override */
	async listModels(provider) {
		if (this.dependencies.options().enabled === false) return [];
		// Let the per-station catalog and tier metadata load before answering.
		await this.dependencies.loadMetadata?.();
		return this.entries().map(({ id, entry }) => ({
			provider,
			id,
			name: entry.name ?? id,
			...(Array.isArray(entry.input) ? { inputModalities: /** @type {any} */ (entry.input) } : {})
		}));
	}

	/** @override */
	async resolveModel(provider, model, _signal) {
		const config = this.dependencies.options();
		const entry = config.models.find((candidate) => candidate.id === model) ?? { id: model };
		const resolved = this.resolvedEntry(model, entry);
		const info = buildModelInfo({ provider, id: model, resolved, config });
		return info;
	}

	/** @override Bind one settings generation for both metadata and dispatch. */
	async prepareCall(provider, model, signal) {
		return {
			model: await this.resolveModel(provider, model, signal),
			stream: (options) => this.stream({ ...options, provider, model })
		};
	}

	/** @override Stream a model request over the entry's wire protocol. */
	async *stream(options) {
		const config = this.dependencies.options();
		const route = options.provider ?? config.providerRoute;
		if (route !== config.providerRoute) {
			throw new LlmError(`route "${route}" is not served by this adapter`, "INVALID_REQUEST");
		}
		const key = await this.dependencies.resolveApiKey(config.apiKeyEnv);
		assertUsableApiKey(key, "dsh-opendesign-connect", config.apiKeyEnv);

		const entry = config.models.find((candidate) => candidate.id === options.model) ?? { id: options.model };
		const resolved = this.resolvedEntry(options.model, entry);
		const acceptsImages = Array.isArray(resolved.input) && resolved.input.includes("image");
		if (!acceptsImages && resolved.input === undefined && messageHasImages(options.messages)) {
			// Undocumented, not text-only: refusing loudly beats dropping the image
			throw new LlmError(
				`model "${options.model}" has no documented input modalities, so an image cannot be forwarded; declare \"input\": [\"text\",\"image\"] on its entry in this plugin's settings if the model accepts images`,
				"INVALID_REQUEST"
			);
		}
		const images = await prepareImages(options, this.dependencies.resolveAttachments?.(), acceptsImages);

		// An auxiliary call (the session-title generator) must not spend the
		// model's thinking budget: a title costs one short round trip.
		const auxiliary = options.purpose === "session-title";
		const effort = auxiliary ? undefined : /** @type {string|undefined} */ (options.reasoningEffort);
		// Forward an explicit caller maxTokens value when present; otherwise send
		// payloads without output-limit fields so the gateway selects the length.
		// anthropic-messages payloads keep a model capacity value (required).
		const callerMaxTokens = options.maxTokens !== undefined && options.maxTokens > 0
			? Math.max(options.maxTokens, 1024)
			: undefined;
		const omitMaxTokens = callerMaxTokens === undefined && resolved.api !== "anthropic-messages";

		const model = toPiModel({
			id: options.model,
			resolved,
			baseURL: config.baseURL,
			provider: config.providerRoute
		});
		// An unspecified effort omits reasoning controls so the gateway applies the
		// model's own default level; explicit "off" keeps the offWire mapping.
		const wireModel = effort === undefined && model.thinkingLevelMap !== undefined
			? { ...model, thinkingLevelMap: { ...model.thinkingLevelMap, off: null } }
			: model;
		const context = toPiContext({ options, images, api: resolved.api, provider: config.providerRoute });

		const events = streamVia({
			model: wireModel,
			context,
			options: {
				apiKey: key,
				// Messages wire needs bearer auth and anthropic-version alongside x-api-key.
				headers: {
					...attributionHeaders(),
					...(resolved.api === "anthropic-messages"
						? { authorization: `Bearer ${key}`, "anthropic-version": "2023-06-01" }
						: {})
				},
				// the harness owns retries; the wire adapter must not add its own
				maxRetries: 0,
				// Without this the Anthropic SDK applies its own 10-minute default,
				// so a stalled connection hangs the turn instead of failing fast.
				timeoutMs: config.streamTimeoutMs,
				...(effort !== undefined && effort !== "off" ? { reasoning: effort } : {}),
				...(callerMaxTokens !== undefined ? { maxTokens: callerMaxTokens } : {}),
				...(omitMaxTokens ? { onPayload: omitMaxTokensFields } : {}),
				...(typeof options.temperature === "number" ? { temperature: options.temperature } : {}),
				...(options.signal !== undefined ? { signal: options.signal } : {})
			}
		});

		for await (const chunk of events) {
			yield chunk;
		}
	}
}
