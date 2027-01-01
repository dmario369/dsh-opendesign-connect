// @ts-check
/**
 * Official OpenDesign model specs: reads each model's declared maximum output
 * tokens from the public model catalog pages. The maximum output is a property
 * of the model itself, so both the China and International station catalogs
 * use the same values; models without a published page keep the gateway's
 * output budget as their fallback.
 *
 * @module dsh-opendesign-connect/model-specs
 */

const USER_AGENT = "dsh-opendesign-connect/0.1.2";
const MODEL_SITE_ORIGIN = "https://go.opendesign.cn";
const PAGE_TTL_MS = 24 * 60 * 60 * 1000;
const PAGE_CONCURRENCY = 6;
const DATED_SNAPSHOT_SUFFIX = /[-_](?:(?:20)?\d{2})?(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/;

/** Model page slugs that do not follow the model id's spelling. */
const SLUG_ALIASES = Object.freeze({
	"glm-5-3-flashx": "glm-5-3-flash-x",
	"hy4-preview": "hunyuan-h4-preview"
});

/** @type {Map<string, { at: number, modelId: string|null, maxTokens: number|null }>} */
const pageCache = new Map();

/** Forget every cached page (used by tests and a manual refresh). */
export function clearOfficialModelSpecCache() {
	pageCache.clear();
}

/**
 * @param {unknown} id
 * @returns {string}
 */
export function normalizeModelSlug(id) {
	return typeof id === "string" ? id.trim().toLowerCase().replace(/\./g, "-") : "";
}

/**
 * Candidate public page slugs for one model id, including the base id behind
 * a dated snapshot id and the known vendor spellings.
 * @param {unknown} id
 * @returns {string[]}
 */
export function slugCandidatesForModel(id) {
	const normalized = normalizeModelSlug(id);
	if (normalized.length === 0) return [];
	const candidates = [normalized];
	if (typeof id === "string") {
		const trimmed = id.trim();
		if (DATED_SNAPSHOT_SUFFIX.test(trimmed)) {
			const base = normalizeModelSlug(trimmed.replace(DATED_SNAPSHOT_SUFFIX, ""));
			if (base.length > 0) candidates.push(base);
		}
	}
	const alias = SLUG_ALIASES[normalized];
	if (typeof alias === "string") candidates.push(alias);
	return [...new Set(candidates)];
}

/**
 * @param {unknown} slug
 * @returns {string}
 */
export function officialModelPageUrl(slug) {
	return `${MODEL_SITE_ORIGIN}/models/${encodeURIComponent(String(slug))}/`;
}

/**
 * Parse a public model page. The page contains a spec grid with the exact
 * "最大输出" / "Max Output" number and a JSON-LD alternateName holding the
 * model id. A missing max-output field is not an error: media models are not
 * chat models and have no output cap to publish.
 * @param {string} html
 * @returns {{ modelId: string|null, maxTokens: number|null }}
 */
export function parseOfficialModelPage(html) {
	if (typeof html !== "string" || html.length === 0) return { modelId: null, maxTokens: null };
	const modelMatch = html.match(/"alternateName"\s*:\s*"([^"]+)"/i);
	const modelId = modelMatch === null ? null : modelMatch[1];
	const patterns = [
		/<span[^>]*>\s*最大输出\s*<\/span>\s*<strong[^>]*>\s*([0-9][0-9,]*)\s*<\/strong>/i,
		/<span[^>]*>\s*Max\s+Output\s*<\/span>\s*<strong[^>]*>\s*([0-9][0-9,]*)\s*<\/strong>/i,
		/max_tokens[\s\S]{0,240}?(?:≤|&le;)\s*([0-9][0-9,]*)/i
	];
	for (const pattern of patterns) {
		const match = html.match(pattern);
		if (match === null) continue;
		const parsed = Number(match[1].replace(/,/g, ""));
		if (Number.isFinite(parsed) && parsed > 0) return { modelId, maxTokens: parsed };
	}
	return { modelId, maxTokens: null };
}

/**
 * @param {ReadonlyArray<string>} items
 * @param {number} limit
 * @param {(item: string) => Promise<void>} worker
 */
async function mapLimit(items, limit, worker) {
	let next = 0;
	const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
		for (;;) {
			const index = next;
			next += 1;
			if (index >= items.length) return;
			await worker(items[index]);
		}
	});
	await Promise.all(runners);
}

/**
 * Read one public page with the route's own cache.
 * @param {string} slug
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} options
 * @returns {Promise<boolean>}
 */
async function readPage(slug, { fetchImpl = fetch, timeoutMs = 20000 }) {
	const cached = pageCache.get(slug);
	if (cached !== undefined && Date.now() - cached.at < PAGE_TTL_MS) return true;
	try {
		const res = await fetchImpl(officialModelPageUrl(slug), {
			headers: { accept: "text/html", "user-agent": USER_AGENT },
			signal: AbortSignal.timeout(timeoutMs)
		});
		if (!res.ok) {
			// A missing page is a fact worth remembering: a dated snapshot with
			// no page of its own should fall back to its base page without
			// retrying the 404 on every refresh.
			if (res.status === 404) pageCache.set(slug, { at: Date.now(), modelId: null, maxTokens: null });
			return false;
		}
		const html = await res.text();
		const parsed = parseOfficialModelPage(html);
		pageCache.set(slug, { at: Date.now(), modelId: parsed.modelId, maxTokens: parsed.maxTokens });
		return true;
	} catch {
		return false;
	}
}

/**
 * Read official maximum output values for the given model ids.
 *
 * The page cache makes a routine refresh cheap: only new or stale pages are
 * fetched. A failure for one page must not hide values from the others, and a
 * page without a published maximum is simply absent from the result map.
 * @param {{ modelIds?: ReadonlyArray<unknown>, fetchImpl?: typeof fetch, timeoutMs?: number }} [input]
 * @returns {Promise<Map<string, number>>}
 */
export async function fetchOfficialModelLimits({ modelIds = [], fetchImpl = fetch, timeoutMs = 20000 } = {}) {
	const ids = [...new Set(modelIds.filter((id) => typeof id === "string" && id.length > 0))];
	if (ids.length === 0) return new Map();
	const candidates = new Map();
	const needed = new Set();
	for (const id of ids) {
		const slugs = slugCandidatesForModel(id);
		candidates.set(id, slugs);
		for (const slug of slugs) {
			const cached = pageCache.get(slug);
			if (cached === undefined || Date.now() - cached.at >= PAGE_TTL_MS) needed.add(slug);
		}
	}
	await mapLimit([...needed], PAGE_CONCURRENCY, (slug) => readPage(slug, { fetchImpl, timeoutMs }));
	const limits = new Map();
	for (const id of ids) {
		for (const slug of candidates.get(id) ?? []) {
			const cached = pageCache.get(slug);
			if (cached !== undefined && typeof cached.maxTokens === "number" && cached.maxTokens > 0) {
				limits.set(id, cached.maxTokens);
				break;
			}
		}
	}
	return limits;
}
