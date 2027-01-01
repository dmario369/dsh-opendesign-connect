// @ts-check
/**
 * Model catalog: live gateway model list, public pricing documents and saved overrides.
 * Media models are catalogued but excluded from chat routes.
 */

import { plainModelName } from "./display.js";
import { normalizeRegion } from "./regions.js";

/** The public pricing document (no auth, ~40 KB). */
const PLANS_URL = "https://open-design.ai/pricing/plans.json";
/** The domestic public plan/model catalog (no auth). */
const CN_PLANS_URL = "https://api.opendesign.cn/api/v1/public/cn/go-plans";
/** The domestic public API-wallet price table (no auth). */
const CN_MODEL_PRICES_URL = "https://api.opendesign.cn/api/v1/public/model-prices";

/**
 * Persisted settings fields for one model entry (locale-neutral name plus
 * capacities, modalities, thinking levels, and wire protocol).
 * @param {string} id
 * @param {Map<string, Record<string, any>>} [live]
 * @param {string} [apiOverride]
 * @returns {Record<string, unknown> & { id: string }}
 */
export function catalogEntryFields(id, live, apiOverride) {
	const cap = live?.get(id) ?? {};
	const api = apiOverride !== undefined ? apiOverride : cap.api;
	return {
		id,
		...(cap.name !== undefined ? { name: cap.name } : {}),
		...(cap.contextWindow !== undefined ? { contextWindow: cap.contextWindow } : {}),
		...(cap.maxTokens !== undefined ? { maxTokens: cap.maxTokens } : {}),
		...(Array.isArray(cap.input) && cap.input.length > 0 ? { input: [...cap.input] } : {}),
		...(cap.reasoning !== undefined ? { reasoning: cap.reasoning } : {}),
		...(Array.isArray(cap.efforts) && cap.efforts.length > 0 ? { efforts: [...cap.efforts] } : {}),
		...(cap.offWire !== undefined ? { offWire: cap.offWire } : {}),
		...(cap.multiplier !== undefined ? { multiplier: cap.multiplier } : {}),
		...(api !== undefined ? { api } : {})
	};
}

/** Vendor spellings a naive title-case would mangle. */
const VENDOR_WORDS = Object.freeze({
	deepseek: "DeepSeek",
	glm: "GLM",
	gpt: "GPT",
	kimi: "Kimi",
	mimo: "MiMo",
	minimax: "MiniMax",
	hunyuan: "Hunyuan",
	qwen: "Qwen",
	gemini: "Gemini",
	grok: "Grok",
	claude: "Claude",
	muse: "Muse",
	seedream: "Seedream",
	nano: "Nano",
	banana: "Banana",
	wan: "Wan",
	image: "Image",
	speech: "Speech",
	music: "Music",
	sfx: "SFX",
	atlas: "Atlas",
	tripo: "Tripo",
	happywan: "HappyWan",
	preview: "Preview",
	flash: "Flash",
	vision: "Vision",
	code: "Code",
	pro: "Pro",
	eco: "Eco",
	exp: "Exp",
	hy4: "Hy4"
});

/**
 * A readable name for a model id when the public catalog does not name it.
 *
 * `deepseek-v4.1-flash` → `DeepSeek V4.1 Flash`, `glm-5.3-flash` →
 * `GLM-5.3 Flash`, `claude-haiku-5.5` → `Claude Haiku 5.5`.
 * @param {string} id
 * @returns {string}
 */
function prettifyId(id) {
	const pieces = String(id)
		.split(/[-_/]+/)
		.filter((part) => part.length > 0)
		.map((part) => {
			const lower = part.toLowerCase();
			if (VENDOR_WORDS[lower] !== undefined) return VENDOR_WORDS[lower];
			// a version token keeps its digits verbatim (`v4.1` → `V4.1`)
			if (/^v\d/.test(lower)) return "V" + part.slice(1);
			if (/^\d/.test(part)) return part;
			return part.charAt(0).toUpperCase() + part.slice(1);
		});
	// Vendor acronyms bind to their version with a hyphen (`GLM-5.3`, `GPT-6`),
	// while mixed-case names keep a space (`MiniMax M3.1`, `DeepSeek V4.1`) —
	// the vendor's own spelling in both cases.
	let out = "";
	pieces.forEach((piece, index) => {
		if (index === 0) {
			out = piece;
			return;
		}
		const previous = pieces[index - 1];
		const previousIsAcronym = /^[A-Z]{2,}$/.test(previous);
		const pieceIsVersion = /^\d/.test(piece);
		out += (previousIsAcronym && pieceIsVersion ? "-" : " ") + piece;
	});
	return out;
}

const DATED_SNAPSHOT_SUFFIX = /[-_](?:(?:20)?\d{2})?(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/;
const TRAILING_NAME_DATE = /\s+(?:(?:20)?\d{2})?(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/;

/**
 * Strip a trailing date snapshot suffix (`-1214`, `-20261214`, `_261214`) to
 * recover the floating base model id, or `null` when the id has none.
 * @param {unknown} id
 * @returns {string|null}
 */
function datedSnapshotBase(id) {
	if (typeof id !== "string") return null;
	const trimmed = id.trim();
	return DATED_SNAPSHOT_SUFFIX.test(trimmed) ? trimmed.replace(DATED_SNAPSHOT_SUFFIX, "") : null;
}

/**
 * A model id with punctuation removed, so the gateway's `deepseek-v4.1-flash`
 * and the pricing catalog's `deepseek-v4-1-flash` compare equal.
 * @param {unknown} id
 * @returns {string}
 */
export function squashId(id) {
	return typeof id === "string" ? id.toLowerCase().replace(/[^a-z0-9]/g, "") : "";
}

/**
 * Merge the latest official effort levels with previously stored levels.
 * Official order wins; stored levels not returned any more are preserved so a
 * refresh never removes a level already offered or selected.
 * @param {unknown} official
 * @param {unknown} stored
 * @returns {string[]|undefined}
 */
export function mergeEffortLevels(official, stored) {
	const current = Array.isArray(official) ? official : [];
	const previous = Array.isArray(stored) ? stored : [];
	const merged = [...current, ...previous.filter((effort) => !current.includes(effort))];
	return merged.length > 0 ? merged : undefined;
}

/**
 * Whether a model row should render as enabled before the user touches it.
 *
 * Stored entries keep their own switch. An unconfigured live model is only
 * implicitly served when the route is in full-catalog mode (empty configured
 * list); under an explicit selection a newly discovered model starts disabled,
 * so the first click enables it instead of turning an implicit default off.
 *
 * @param {Record<string, any>|undefined} stored
 * @param {string} [modelSource]
 * @param {number} [configuredCount]
 * @returns {boolean}
 */
export function modelEnabledByDefault(stored, modelSource, configuredCount) {
	if (stored !== undefined) return stored.enabled !== false;
	return modelSource === "catalog" && configuredCount === 0;
}

/**
 * Compose one saved model entry from fresh catalog fields, the previous stored
 * entry and an optional preference patch.
 *
 * - Official effort levels stay authoritative and new ones appear first.
 * - Previously stored effort levels are appended, so old choices survive.
 * - The stored `selectedEfforts` subset (or a patch) is preserved verbatim;
 *   new levels are never auto-checked for an already customized model.
 * - A model with no explicit selection stays free of `selectedEfforts`, so
 *   untouched models default to all levels — including newly added ones.
 *
 * @param {Record<string, any>} fresh
 * @param {Record<string, any>|undefined} stored
 * @param {string | Record<string, any>} [patch]
 * @returns {Record<string, any>}
 */
export function composeModelEntry(fresh, stored, patch) {
	const id = typeof patch === "string" ? patch : patch?.id ?? fresh.id;
	const base = stored === undefined ? { ...fresh, id } : { ...fresh, ...stored, id };
	if (stored !== undefined) {
		const mergedEfforts = mergeEffortLevels(fresh.efforts, stored.efforts);
		if (mergedEfforts !== undefined) base.efforts = mergedEfforts;
		else delete base.efforts;
	}
	if (patch === undefined || typeof patch === "string") return base;
	const next = {
		...base,
		...(patch.enabled !== undefined ? { enabled: patch.enabled !== false } : {}),
		...(Array.isArray(patch.selectedEfforts) ? { selectedEfforts: [...patch.selectedEfforts] } : {})
	};
	if (patch.defaultEffort !== undefined) {
		if (typeof patch.defaultEffort === "string" && patch.defaultEffort.length > 0) next.defaultEffort = patch.defaultEffort;
		else delete next.defaultEffort;
	}
	return next;
}

/**
 * Stored form of one model entry. In the profile config, presence in the
 * list means enabled, so the runtime `enabled` flag is never persisted.
 * @param {Record<string, any>} entry
 * @returns {Record<string, any>}
 */
export function modelEntryForStorage(entry) {
	const { enabled, ...stored } = entry;
	return stored;
}

/**
 * Stored forms of the enabled models in a list.
 * @param {ReadonlyArray<Record<string, any>>} entries
 * @returns {Array<Record<string, any>>}
 */
export function enabledModelEntries(entries) {
	return entries.filter((entry) => entry.enabled !== false).map(modelEntryForStorage);
}

/**
 * Merge a preference update into the persisted model list: disabled items
 * remove their entries, enabled items are stored as complete entries without
 * `enabled`, existing enabled entries missing from a stale update are kept,
 * and legacy disabled entries are always dropped.
 * @param {ReadonlyArray<{ id?: string, enabled?: boolean }>} items
 * @param {ReadonlyArray<Record<string, any>>} existing
 * @param {ReadonlyArray<Record<string, any>>} enabledEntries
 * @returns {Array<Record<string, any>>}
 */
export function mergeModelStorage(items, existing, enabledEntries) {
	const requested = new Set(enabledEntries.map((entry) => entry.id));
	const disabled = new Set(items.filter((item) => item.enabled === false).map((item) => item.id));
	const next = enabledEntries.map(modelEntryForStorage);
	for (const entry of existing) {
		if (entry.enabled === false || disabled.has(entry.id) || requested.has(entry.id)) continue;
		next.push(modelEntryForStorage(entry));
	}
	return next;
}

/**
 * Extract effort ids from a gateway array of strings or `{ id }` objects.
 * @param {unknown} value
 * @returns {string[]|undefined}
 */
function effortIds(value) {
	if (!Array.isArray(value)) return undefined;
	const ids = value
		.map((item) => {
			if (typeof item === "string") return item;
			if (item === null || typeof item !== "object") return undefined;
			for (const key of ["id", "value", "name", "effort", "level"]) {
				if (typeof /** @type {any} */ (item)[key] === "string") return /** @type {any} */ (item)[key];
			}
			return undefined;
		})
		.filter((id) => typeof id === "string" && id.length > 0);
	const unique = [...new Set(ids)];
	return unique.length > 0 ? unique : undefined;
}

/**
 * Find the official reasoning-effort list on a gateway model row, accepting
 * the spellings used by the gateway and the pricing metadata.
 * @param {Record<string, any>} row
 * @returns {string[]|undefined}
 */
function findEfforts(row) {
	const metadata = row.metadata !== null && typeof row.metadata === "object" ? row.metadata : {};
	const candidates = [
		row.efforts,
		row.reasoning_efforts,
		row.supported_efforts,
		row.reasoning_effort_levels,
		row.reasoning_levels,
		row.thinking_levels,
		metadata.efforts,
		metadata.reasoning_efforts,
		metadata.supported_reasoning_efforts,
		metadata.reasoning_effort_levels,
		metadata.reasoning_levels,
		metadata.thinking_levels,
		metadata.reasoning?.efforts,
		metadata.reasoning?.levels,
		metadata.capabilities?.reasoning?.efforts,
		row.reasoning?.efforts,
		row.reasoning?.levels,
		row.capabilities?.reasoning?.efforts,
		row.reasoning,
		metadata.reasoning,
		row.capabilities?.reasoning
	];
	for (const candidate of candidates) {
		const ids = effortIds(candidate);
		if (ids !== undefined) return ids;
	}
	const scan = (value, depth, seen) => {
		if (value === null || typeof value !== "object" || Array.isArray(value) || depth > 4 || seen.has(value)) return undefined;
		seen.add(value);
		for (const [key, child] of Object.entries(value)) {
			if (/effort|thinking|level/i.test(key)) {
				let ids = effortIds(child);
				if (ids === undefined && child !== null && typeof child === "object" && !Array.isArray(child)) {
					ids = effortIds(child.enum) ?? effortIds(child.values) ?? effortIds(child.allowed);
				}
				if (ids !== undefined) return ids;
			}
			if (child !== null && typeof child === "object" && !Array.isArray(child)) {
				const found = scan(child, depth + 1, seen);
				if (found !== undefined) return found;
			}
		}
		return undefined;
	};
	return scan(row, 0, new Set());
}

/**
 * Published reasoning levels for models whose gateway row only names a default
 * reasoning_effort. DeepSeek and Kimi expose max; GLM and Qwen stop at high
 * (Qwen's "none" is represented by the picker's off state).
 * @param {string} id
 * @param {unknown} defaultEffort
 * @returns {string[]|undefined}
 */
function fallbackEfforts(id, defaultEffort) {
	if (typeof defaultEffort !== "string" || defaultEffort.length === 0) return undefined;
	const levels = new Set(["low", "medium", "high"]);
	if (/^(?:deepseek|kimi)-/i.test(id)) levels.add("max");
	if (defaultEffort !== "off" && defaultEffort !== "none") levels.add(defaultEffort);
	const known = ["minimal", "low", "medium", "high", "xhigh", "max"];
	const ordered = known.filter((level) => levels.has(level));
	for (const level of levels) if (!ordered.includes(level)) ordered.push(level);
	return ordered;
}

/**
 * Read the API-wallet consumption multiplier from every shape the gateway or
 * pricing catalog has used for it (`multiplier` first, then credit aliases).
 * @param {unknown} source
 * @returns {number|undefined}
 */
function readMultiplier(source) {
	if (source === null || typeof source !== "object") return undefined;
	const record = /** @type {Record<string, any>} */ (source);
	const metadata = record.metadata !== null && typeof record.metadata === "object" ? record.metadata : {};
	const apiWalletRate = record.apiWalletRate !== null && typeof record.apiWalletRate === "object" ? record.apiWalletRate : {};
	for (const value of [record.multiplier, record.creditMultiplier, record.credit_multiplier, apiWalletRate.multiplier, metadata.multiplier, metadata.creditMultiplier, metadata.credit_multiplier]) {
		if (typeof value === "number" && Number.isFinite(value)) return value;
		if (typeof value === "string" && value.trim().length > 0) {
			const parsed = Number(value);
			if (Number.isFinite(parsed)) return parsed;
		}
	}
	return undefined;
}

/**
 * Normalize one gateway `/v1/models` row into the plugin's catalog shape.
 * Only facts the row actually carries become fields, so the merge never
 * overwrites a catalog value with `undefined`.
 * @param {Record<string, unknown>} row
 * @returns {{ id: string, entry: Record<string, any> } | undefined}
 */
function normalizeLiveModel(row) {
	if (row === null || typeof row !== "object") return undefined;
	const id = typeof row.id === "string" && row.id.length > 0 ? row.id : undefined;
	if (id === undefined) return undefined;
	/** @type {Record<string, unknown>} */
	const entry = {};
	const name = typeof row.name === "string" && row.name.length > 0 ? row.name : undefined;
	if (name !== undefined) entry.name = name;
	// `context_length` is the real window; `metadata.context_limit` repeats it
	const context = row.context_length ?? /** @type {any} */ (row.metadata)?.context_limit;
	if (typeof context === "number" && Number.isInteger(context) && context > 0) entry.contextWindow = context;
	const output = row.max_completion_tokens ?? /** @type {any} */ (row.metadata)?.output_budget;
	if (typeof output === "number" && Number.isInteger(output) && output > 0) entry.maxTokens = output;
	// THE multimodal fact: the gateway's own accepted input/output modalities
	const architecture = row.architecture !== null && typeof row.architecture === "object" ? /** @type {any} */ (row.architecture) : {};
	if (Array.isArray(architecture.input_modalities)) {
		const input = architecture.input_modalities.filter((modality) => modality === "text" || modality === "image");
		if (input.length > 0) entry.input = input;
	}
	if (Array.isArray(architecture.output_modalities)) {
		const outputs = architecture.output_modalities.filter((modality) => typeof modality === "string" && modality.length > 0);
		if (outputs.length > 0 && !outputs.includes("text")) entry.kind = outputs[0];
	}
	const metadata = /** @type {any} */ (row.metadata);
	const multiplier = readMultiplier(row);
	if (multiplier !== undefined) entry.multiplier = multiplier;
	const rawReasoning = /** @type {any} */ (row.reasoning);
	const capabilitiesReasoning = /** @type {any} */ (row.capabilities)?.reasoning;
	const reasoningFlag = row.supports_reasoning === true
		|| rawReasoning === true
		|| (rawReasoning !== null && typeof rawReasoning === "object" && !Array.isArray(rawReasoning)
			&& (rawReasoning.supported === true || rawReasoning.enabled === true || rawReasoning.supports_reasoning === true))
		|| metadata?.reasoning === true
		|| metadata?.supports_reasoning === true
		|| capabilitiesReasoning === true
		|| (capabilitiesReasoning !== null && typeof capabilitiesReasoning === "object"
			&& (capabilitiesReasoning.supported === true || capabilitiesReasoning.enabled === true || capabilitiesReasoning.supports_reasoning === true));
	if (reasoningFlag) entry.reasoning = true;
	// A model's own default effort, when the gateway states one
	const defaultEffort = metadata?.reasoning_effort;
	if (typeof defaultEffort === "string" && defaultEffort.length > 0) {
		entry.defaultEffort = defaultEffort;
		entry.reasoning = true;
	}
	const liveEfforts = findEfforts(/** @type {Record<string, any>} */ (row));
	const efforts = liveEfforts ?? fallbackEfforts(id, defaultEffort);
	if (efforts !== undefined) {
		entry.efforts = efforts;
		// An official effort list is itself proof that the model is editable,
		// even when the gateway omits or misspells supports_reasoning.
		entry.reasoning = true;
	}
	return { id, entry };
}

/**
 * The gateway's rows out of its `/v1/models` envelope.
 * @param {unknown} payload
 * @returns {Array<Record<string, unknown>>}
 */
function extractRows(payload) {
	const data = /** @type {any} */ (payload)?.data;
	return Array.isArray(data) ? data.filter((row) => row !== null && typeof row === "object") : [];
}

/**
 * Fetch the gateway's live model list.
 *
 * Authenticated: a blank or wrong key answers `401 missing_api_key`, which is
 * exactly what makes this a credential check as well as a listing.
 * @param {string} baseURL
 * @param {string} apiKey
 * @param {{ timeoutMs?: number, retries?: number, fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<Array<Record<string, unknown>>>}
 */
export async function fetchLiveModels(baseURL, apiKey, { timeoutMs = 15000, retries = 2, fetchImpl = fetch } = {}) {
	const url = `${String(baseURL).replace(/\/+$/, "")}/models`;
	/** @type {unknown} */
	let lastError;
	for (let attempt = 0; attempt <= retries; attempt += 1) {
		try {
			const res = await fetchImpl(url, {
				headers: { accept: "application/json", authorization: `Bearer ${apiKey}` },
				signal: AbortSignal.timeout(timeoutMs)
			});
			if (res.status === 401 || res.status === 403) {
				throw new Error(`gateway /models rejected the credential (HTTP ${res.status})`);
			}
			if (!res.ok) throw new Error(`gateway /models ${res.status}`);
			const payload = await res.json();
			const rows = extractRows(payload);
			if (rows.length === 0) throw new Error("gateway /models returned no models");
			return rows;
		} catch (error) {
			lastError = error;
			// a refused credential will not become valid on a retry
			if (/\b40[13]\b/.test(error instanceof Error ? error.message : String(error))) break;
			if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
		}
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Fetch the public pricing catalog. Optional: a failure only costs the pretty
 * names and tier metadata, never the model list itself.
 * @param {{ timeoutMs?: number, fetchImpl?: typeof fetch, region?: unknown }} [options]
 * @returns {Promise<{ models: Map<string, Record<string, any>>, plans: Array<Record<string, any>>, error: string|null }>}
 */
export async function fetchPlans({ timeoutMs = 15000, fetchImpl = fetch, region = "inter" } = {}) {
	const regionId = normalizeRegion(region);
	try {
		const res = await fetchImpl(regionId === "cn" ? CN_PLANS_URL : PLANS_URL, {
			headers: { accept: "application/json" },
			signal: AbortSignal.timeout(timeoutMs)
		});
		if (!res.ok) throw new Error(`pricing catalog HTTP ${res.status}`);
		const payload = /** @type {any} */ (await res.json());
		/** @type {Map<string, Record<string, any>>} */
		const models = new Map();
		if (regionId === "cn") {
			for (const plan of Array.isArray(payload?.plans) ? payload.plans : []) {
				if (plan === null || typeof plan !== "object" || typeof plan.tier !== "string" || plan.tier.length === 0) continue;
					for (const row of Array.isArray(plan.models) ? plan.models : []) {
						if (row === null || typeof row !== "object") continue;
						const key = squashId(typeof row.slug === "string" && row.slug.length > 0 ? row.slug : row.publicModelId);
					if (key.length === 0) continue;
					let entry = models.get(key);
					if (entry === undefined) {
						entry = {
							id: typeof row.slug === "string" && row.slug.length > 0 ? row.slug : key,
							name: typeof row.name === "string" && row.name.length > 0 ? row.name : prettifyId(String(row.slug ?? key)),
							kind: row.type === "llm" || typeof row.type !== "string" ? "text" : row.type,
							apiOnly: false,
							tierAvailability: {}
						};
						models.set(key, entry);
						}
						entry.tierAvailability[plan.tier] = { available: true };
					}
				}
		} else if (Array.isArray(payload?.models)) {
			for (const row of payload.models) {
				if (row === null || typeof row !== "object") continue;
				const key = squashId(row.id);
				if (key.length === 0) continue;
				models.set(key, /** @type {Record<string, any>} */ (row));
			}
		}
			if (regionId === "cn") {
				try {
					const priceRes = await fetchImpl(CN_MODEL_PRICES_URL, {
						headers: { accept: "application/json" },
						signal: AbortSignal.timeout(timeoutMs)
					});
					if (priceRes.ok) {
						const pricePayload = /** @type {any} */ (await priceRes.json());
						for (const row of Array.isArray(pricePayload?.data) ? pricePayload.data : []) {
							if (row === null || typeof row !== "object") continue;
							const id = typeof row.model === "string" && row.model.length > 0 ? row.model : "";
							if (id.length === 0) continue;
							const multiplier = readMultiplier(row);
							if (multiplier === undefined) continue;
							const key = squashId(id);
							let entry = models.get(key);
							if (entry === undefined) {
								entry = { id, name: prettifyId(id), kind: "text", apiOnly: false, tierAvailability: {} };
								models.set(key, entry);
							}
							entry.multiplier = multiplier;
						}
					}
				} catch {
					// Model prices are supplementary; missing them only hides wallet multipliers.
				}
			}
			return { models, plans: Array.isArray(payload?.plans) ? payload.plans : [], error: null };
	} catch (error) {
		return { models: new Map(), plans: [], error: error instanceof Error ? error.message : String(error) };
	}
}

/** The wire value that turns thinking off (verified: accepted, no reasoning). */
const OFF_WIRE = "none";

/**
 * Merge the gateway's live list with the public pricing catalog.
 *
 * The gateway decides WHO exists and what the model can take; the pricing
 * catalog contributes names, the model KIND (text/image/video/audio) and the
 * tier each needs. Media models are catalogued but never served as chat models:
 * the gateway answers them on `/images/generations`-style routes, not on the
 * three chat wires, so listing them in the picker would only produce a call
 * that cannot stream.
 *
 * @param {ReadonlyArray<Record<string, unknown>>} liveRows
 * @param {Map<string, Record<string, any>>} [plans]
 * @returns {{ catalog: Map<string, Record<string, any>>, liveIds: string[], mediaIds: string[], unpriced: string[] }}
 */
export function mergeCatalog(liveRows, plans) {
	/** @type {Map<string, Record<string, any>>} */
	const catalog = new Map();
	/** @type {string[]} */
	const liveIds = [];
	/** @type {string[]} */
	const mediaIds = [];
	/** @type {string[]} */
	const unpriced = [];
	/** @type {Array<{ id: string, entry: Record<string, any> }>} */
	const normalizedRows = [];
	/** @type {Set<string>} */
	const seenIds = new Set();
	for (const row of liveRows) {
		const normalized = normalizeLiveModel(row);
		if (normalized === undefined || seenIds.has(normalized.id)) continue;
		seenIds.add(normalized.id);
		normalizedRows.push(normalized);
	}
	const squashedLiveIds = new Set(normalizedRows.map(({ id }) => squashId(id)));
	for (const { id, entry } of normalizedRows) {
		const directPriced = plans?.get(squashId(id));
		const snapshotBase = datedSnapshotBase(id);
		const basePriced = directPriced === undefined && snapshotBase !== null
			? plans?.get(squashId(snapshotBase))
			: undefined;
		const priced = directPriced ?? basePriced;
		const kind = typeof entry.kind === "string"
			? entry.kind
			: typeof priced?.kind === "string"
				? priced.kind
				: "text";
		let fallbackName = prettifyId(id);
		if (typeof directPriced?.name === "string" && directPriced.name.length > 0) {
			const pricedNameKey = squashId(directPriced.name);
			if (snapshotBase === null
				&& pricedNameKey !== squashId(id)
				&& squashedLiveIds.has(pricedNameKey)
				&& TRAILING_NAME_DATE.test(directPriced.name)) {
				const stripped = directPriced.name.replace(TRAILING_NAME_DATE, "").trim();
				fallbackName = stripped.length > 0 ? stripped : prettifyId(id);
			} else {
				fallbackName = directPriced.name;
			}
		}
				const officialEfforts = mergeEffortLevels(entry.efforts, priced?.efforts);
				const pricedMultiplier = typeof priced?.multiplier === "number"
					? priced.multiplier
					: typeof priced?.creditMultiplier === "number" ? priced.creditMultiplier : undefined;
				const multiplier = entry.multiplier ?? pricedMultiplier;
				const merged = {
					...entry,
					name: entry.name ?? fallbackName,
					kind,
					...(multiplier !== undefined ? { multiplier, creditMultiplier: multiplier } : {}),
			...(priced?.tierAvailability !== undefined ? { tierAvailability: priced.tierAvailability } : {}),
			...(priced?.apiOnly === true ? { apiOnly: true } : {}),
			...(officialEfforts !== undefined ? { efforts: [...officialEfforts] } : {}),
			...(entry.reasoning === true
				? {
					offWire: OFF_WIRE,
					defaultEffort: entry.defaultEffort ?? "high"
				}
				: {})
		};
		catalog.set(id, merged);
		if (kind !== "text") {
			mediaIds.push(id);
			continue;
		}
		liveIds.push(id);
		if (priced === undefined) unpriced.push(id);
	}
	return { catalog, liveIds, mediaIds, unpriced };
}

/**
 * Merge one configured entry over the live catalog facts.
 *
 * The resolved `name` is always plain: the picker must not receive names with
 * localized capability suffixes such as `DeepSeek V4.1 Flash · 推理 · 图文`.
 * Capabilities remain separate fields (`input`, `reasoning`) for request
 * validation.
 *
 * @param {string} id
 * @param {Record<string, unknown> & { id?: string }} [entry]
 * @param {Map<string, Record<string, any>>} [catalog]
 * @returns {Record<string, any>}
 */
export function resolveEntry(id, entry, catalog) {
	const cap = catalog?.get(id) ?? {};
	const catalogEfforts = Array.isArray(cap.efforts) ? cap.efforts : undefined;
	const storedEfforts = Array.isArray(entry?.efforts) ? entry.efforts : undefined;
	const mergedEfforts = mergeEffortLevels(catalogEfforts, storedEfforts);
	const selectedRaw = Array.isArray(entry?.selectedEfforts) ? entry.selectedEfforts : undefined;
	const availableEfforts = mergedEfforts === undefined
		? selectedRaw === undefined ? undefined : [...selectedRaw]
		: [...mergedEfforts, ...(selectedRaw ?? []).filter((effort) => !mergedEfforts.includes(effort))];
	const selectedEfforts = selectedRaw === undefined
		? availableEfforts === undefined ? undefined : [...availableEfforts]
		: [...selectedRaw];
	const declaredInput = Array.isArray(entry?.input) && entry.input.length > 0 ? entry.input : undefined;
	const reasoning = entry?.reasoning === true || cap.reasoning === true || availableEfforts !== undefined;
	const offeredEfforts = selectedEfforts ?? [];
	const storedDefault = typeof entry?.defaultEffort === "string" && entry.defaultEffort.length > 0 ? entry.defaultEffort : undefined;
	const defaultEffort = storedDefault !== undefined && offeredEfforts.includes(storedDefault)
		? storedDefault
		: highestEffort(offeredEfforts);
	return {
		name: plainModelName(/** @type {any} */ (entry), cap),
		contextWindow: /** @type {any} */ (entry?.contextWindow) ?? cap.contextWindow,
		maxTokens: /** @type {any} */ (entry?.maxTokens) ?? cap.maxTokens,
		input: declaredInput ?? cap.input,
		reasoning,
		efforts: selectedEfforts,
		availableEfforts,
		selectedEfforts,
		enabled: entry?.enabled !== false,
		offWire: /** @type {any} */ (entry?.offWire) ?? cap.offWire ?? null,
		api: /** @type {any} */ (entry?.api) ?? cap.api,
		defaultEffort,
		kind: cap.kind,
		creditMultiplier: cap.creditMultiplier,
		multiplier: cap.multiplier ?? cap.creditMultiplier ?? /** @type {any} */ (entry?.multiplier),
		tierAvailability: cap.tierAvailability
	};
}

/** Known reasoning-level order from lowest to highest. */
const EFFORT_PRIORITY = Object.freeze({
	minimal: 1,
	low: 2,
	medium: 3,
	high: 4,
	xhigh: 5,
	max: 6
});

/**
 * The highest offered reasoning level (max wins over high, high over medium,
 * and so on). Unknown custom levels fall back to list order.
 * @param {ReadonlyArray<string>} efforts
 * @returns {string|undefined}
 */
function highestEffort(efforts) {
	let best;
	let bestRank = 0;
	for (const effort of efforts) {
		const rank = EFFORT_PRIORITY[/** @type {keyof typeof EFFORT_PRIORITY} */ (effort)];
		if (rank !== undefined && rank > bestRank) {
			bestRank = rank;
			best = effort;
		}
	}
	if (best !== undefined) return best;
	for (let index = efforts.length - 1; index >= 0; index -= 1) {
		const effort = efforts[index];
		if (effort !== "off" && effort !== "none") return effort;
	}
	return undefined;
}

/**
 * The model entries a route actually serves.
 *
 * `modelSource` disambiguates an empty list, which would otherwise be
 * overloaded: under `catalog` it means "I have not chosen, serve everything the
 * gateway lists", while under `selected` it means "I chose nothing". Without the
 * distinction, disabling the last model would silently re-enable everything.
 * @param {ReadonlyArray<Record<string, unknown> & { id: string }>} configured
 * @param {string} [modelSource] - "catalog" or "selected".
 * @param {ReadonlyArray<string>} [liveIds] - ids the gateway lists, in its order.
 * @returns {Array<Record<string, unknown> & { id: string }>}
 */
export function servedEntries(configured, modelSource, liveIds) {
	if (modelSource === "selected" || configured.length > 0) return configured.filter((entry) => entry.enabled !== false).map((entry) => ({ ...entry }));
	return catalogIds(liveIds).map((id) => ({ id }));
}

/**
 * Whether a live Session's recorded model effort was removed by the latest
 * reasoning-level selection. "off" is always advertised by this adapter, and
 * a selection without an explicit effort follows the adapter default.
 *
 * @param {Readonly<{ provider: string, model: string, reasoningEffort?: string }>|undefined} selection
 * @param {string} providerRoute
 * @param {ReadonlyArray<Record<string, any>>} models
 * @returns {boolean}
 */
export function selectionNeedsReselect(selection, providerRoute, models) {
	if (selection === undefined || selection.provider !== providerRoute) return false;
	const effort = selection.reasoningEffort;
	if (effort === undefined || effort === "off") return false;
	const entry = models.find((model) => model.id === selection.model);
	if (entry === undefined || !Array.isArray(entry.selectedEfforts)) return false;
	return !entry.selectedEfforts.includes(effort);
}

/**
 * Every model id the gateway lists, in gateway order. Empty when the list has
 * not loaded — there is no offline model list by design, only the entries the
 * user has configured.
 * @param {ReadonlyArray<string>} [liveIds]
 * @returns {string[]}
 */
function catalogIds(liveIds) {
	return liveIds === undefined ? [] : [...liveIds];
}
