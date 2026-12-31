// @ts-check
/**
 * Local Cordis host, credential, HTTP route and browser bundle helpers.
 * @module dsh-opendesign-connect/host-helpers
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { LlmError, assertUsableApiKey, launchEnvironmentOf } from "./compat.js";

/**
 * Read a settings value on both settings generations.
 * @param {any} ctx
 * @param {string} ns
 */
export function settingsValue(ctx, ns) {
	if (typeof ctx.settings?.get === "function") return ctx.settings.get(ns);
	if (typeof ctx.settings?.describe !== "function") return undefined;
	return ctx.settings.describe().find((entry) => entry.ns === ns)?.value;
}

/**
 * Resolve an optional credential from `ctx.get("credentials")` or the launch environment.
 * @param {any} ctx
 * @param {string} refName
 * @returns {Promise<string|undefined>}
 */
export async function resolveCredential(ctx, refName) {
	const credentials = ctx.get("credentials");
	const hit = credentials !== undefined ? await credentials.resolve(refName) : launchEnvironmentOf(ctx).get(refName);
	const value = /** @type {any} */ (hit)?.value;
	return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * Require a non-empty, header-safe credential.
 * @param {any} ctx
 * @param {string} refName
 * @param {string} [pkg]
 * @returns {Promise<string>}
 */
export async function requireCredential(ctx, refName, pkg = "dsh-opendesign-connect") {
	const value = await resolveCredential(ctx, refName);
	if (value === undefined) {
		throw new LlmError(`no API key — store credential ${refName} (Web Settings → Models, or ~/.dsh/.credentials.yaml)`, "MISSING_CREDENTIAL");
	}
	return assertUsableApiKey(value, pkg, refName);
}

/**
 * Read and parse a JSON request body (empty body becomes `{}`).
 * @param {import("node:http").IncomingMessage} req
 * @returns {Promise<Record<string, unknown>>}
 */
export function readJsonBody(req) {
	return new Promise((resolve, reject) => {
		/** @type {Buffer[]} */
		const chunks = [];
		req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
		req.on("end", () => {
			try {
				const text = Buffer.concat(chunks).toString("utf8");
				resolve(text.length === 0 ? {} : JSON.parse(text));
			} catch {
				reject(new Error("invalid JSON body"));
			}
		});
		req.on("error", reject);
	});
}

/**
 * Normalize a gateway base URL to end in a version segment (`.../v1`).
 * @param {string} baseURL
 */
export function wireBase(baseURL) {
	const base = String(baseURL ?? "").replace(/\/+$/, "");
	return /\/v\d+$/.test(base) ? base : `${base}/v1`;
}

/**
 * Refuse state-changing requests that are not same-origin JSON POSTs.
 * @param {import("node:http").IncomingMessage} req
 */
export function assertMutationRequest(req) {
	const method = String(req.method ?? "GET").toUpperCase();
	if (method !== "POST") throw new Error(`${method} is not allowed here; use POST`);
	const headers = /** @type {any} */ (req.headers ?? {});
	const site = headers["sec-fetch-site"];
	if (typeof site === "string" && site.length > 0 && site !== "same-origin" && site !== "none") {
		throw new Error("cross-site requests are refused");
	}
	const contentType = headers["content-type"];
	if (typeof contentType === "string" && contentType.length > 0 && !contentType.toLowerCase().startsWith("application/json")) {
		throw new Error("content-type must be application/json");
	}
}

/** @param {string} text */
function shortHash(text) {
	return createHash("sha256").update(text).digest("hex").slice(0, 12);
}

/**
 * Insert one bundle row into `window.__DSH_BOOT__` unless its id already exists.
 * @param {string} html
 * @param {{ id: string, url: string, rev: string, inject?: string[], immediately?: boolean }} row
 */
function injectGraphRow(html, row) {
	const marker = "window.__DSH_BOOT__ = ";
	const start = html.indexOf(marker);
	if (start === -1) return html;
	const bodyStart = start + marker.length;
	const end = html.indexOf("</script>", bodyStart);
	if (end === -1) return html;
	let graph;
	try { graph = JSON.parse(html.slice(bodyStart, end).trim()); } catch { return html; }
	if (!Array.isArray(graph)) return html;
	if (graph.some((entry) => entry !== null && typeof entry === "object" && entry.id === row.id)) return html;
	graph.push(row);
	return html.slice(0, bodyStart) + JSON.stringify(graph).replaceAll("<", "\\u003c") + html.slice(end);
}

/**
 * Serve a plugin's browser `client.js` and register its boot-graph row.
 * @param {any} ctx
 * @param {{ id: string, routePath: string, bundleUrl: URL | string, inject?: string[], immediately?: boolean }} opts
 * @returns {boolean}
 */
export function mountClientBundle(ctx, { id, routePath, bundleUrl, inject = ["@deepseek-ai/dsh-client-runtime"], immediately = true }) {
	let bytes;
	try { bytes = readFileSync(bundleUrl); } catch { return false; }
	const rev = shortHash(bytes.toString("utf8"));
	const serveBundle = async (_req, res) => {
		res.setHeader("content-type", "text/javascript; charset=utf-8");
		res.setHeader("cache-control", "no-cache");
		let latest = bytes;
		try { latest = readFileSync(bundleUrl); } catch { /* use startup bytes */ }
		res.end(latest);
	};
	ctx.effect(() => ctx.webServer.register({ kind: "exact", path: routePath, handler: serveBundle }), `${id}: client bundle route`);
	ctx.effect(() => ctx.webServer.tapIndex((html) => injectGraphRow(html, { id, url: `${routePath}?rev=${rev}`, rev, inject, immediately })), `${id}: boot graph injection`);
	return true;
}

/**
 * Set uncached JSON response headers.
 * @param {import("node:http").ServerResponse} res
 */
export function jsonResponse(res) {
	res.setHeader("content-type", "application/json; charset=utf-8");
	res.setHeader("cache-control", "no-store");
}

/**
 * Active UI language from DSH's `locale` settings (`"zh"` | `"en"`).
 * @param {any} ctx
 * @returns {"zh"|"en"}
 */
export function uiLocale(ctx) {
	return settingsValue(ctx, "locale")?.preference === "en" ? "en" : "zh";
}

/**
 * Run `worker` over `items` with bounded concurrency, preserving order.
 * @template T, R
 * @param {ReadonlyArray<T>} items
 * @param {number} limit
 * @param {(item: T, index: number) => Promise<R>} worker
 * @returns {Promise<R[]>}
 */
export async function mapLimit(items, limit, worker) {
	const results = new Array(items.length);
	let next = 0;
	const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
		for (;;) {
			const index = next++;
			if (index >= items.length) return;
			results[index] = await worker(items[index], index);
		}
	});
	await Promise.all(runners);
	return results;
}

/**
 * Bind plugin configuration to DSH settings (`settings` service or Loader `configEditor`).
 * @param {any} ctx
 * @param {{ ns: string, Config: (raw: unknown) => any, rawConfig?: Record<string, unknown> }} opts
 */
export function createSettingsBinding(ctx, { ns, Config, rawConfig = {} }) {
	const legacySettings = typeof ctx.settings?.register === "function" && typeof ctx.settings?.get === "function";
	const legacySectionInstaller = legacySettings && typeof ctx.settings?.installSection === "function";
	let directConfig = rawConfig;
	let current = () => directConfig;
	let lastRaw;
	let memoized;

	const invalidate = () => { lastRaw = undefined; memoized = undefined; };
	const resolved = () => {
		const raw = current();
		if (raw === lastRaw && memoized !== undefined) return memoized;
		const next = Config(raw);
		lastRaw = raw;
		memoized = next;
		return next;
	};
	resolved();

	/** @param {() => void} onChange */
	const attach = (onChange) => {
		const runChange = () => { invalidate(); onChange(); };
		const hooks = { setSource: (source) => { current = source; invalidate(); }, onChange: runChange };
		if (legacySectionInstaller) {
			ctx.settings.installSection(ctx, ns, Config, rawConfig, hooks);
		} else if (legacySettings) {
			const scope = ctx.settings.register(ns, Config, { base: rawConfig });
			current = typeof scope?.get === "function" ? () => scope.get() : () => ctx.settings.get(ns) ?? rawConfig;
			runChange();
			if (typeof scope?.watch === "function") ctx.effect(() => scope.watch(runChange), `${ns}: settings watcher`);
		} else {
			if (typeof ctx.settings?.configure === "function") {
				ctx.effect(() => ctx.settings.configure({ auto: false }, ctx.fiber), `${ns}: settings presentation`);
			}
			runChange();
		}
	};

	/** @param {Record<string, unknown>} patch */
	const updateOwnConfig = async (patch) => {
		if (legacySettings) {
			await ctx.settings.update(ns, patch);
			return resolved();
		}
		const entry = ctx.fiber?.entry;
		const editor = ctx.get("configEditor");
		if (entry !== undefined && typeof editor?.edit === "function") {
			let written;
			await editor.edit(entry, (raw) => {
				const base = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
				written = { ...base, ...structuredClone(patch) };
				Config(written);
				return written;
			});
			return Config(written ?? { ...resolved(), ...patch });
		}
		if (typeof ctx.settings?.update === "function") {
			const targetNs = ctx.fiber?.entry?.options?.id ?? ns;
			await ctx.settings.update(targetNs, patch);
			return Config(settingsValue(ctx, targetNs) ?? { ...resolved(), ...patch });
		}
		throw new Error("DSH has no writable configuration service for this plugin");
	};

	return { legacySettings, invalidate, resolved, attach, updateOwnConfig };
}

/** Read a response body as text, returning `""` on failure. @param {any} res */
async function responseText(res) {
	try { return await res.text(); } catch { return ""; }
}

/** Wire completion path for one protocol. @param {string} api */
function completionPath(api) {
	if (api === "anthropic-messages") return "messages";
	if (api === "openai-responses") return "responses";
	return "chat/completions";
}

/** Minimal request body for a credential probe (zero tokens). @param {string} api @param {string} model */
function probeBody(api, model) {
	return api === "openai-responses" ? { model, max_output_tokens: 1, input: [] } : { model, max_tokens: 1, messages: [] };
}

const MODEL_UNAVAILABLE_RE = /model is unavailable|model not (?:found|available)|no such model|unknown model|model does not exist|not a valid model|unsupported model|model has been (?:removed|retired|deprecated)/i;

/**
 * Classify a probe response status/message into availability.
 * @param {number} status
 * @param {string} message
 * @param {boolean} credentialRejected
 */
function availabilityOf(status, message, credentialRejected) {
	if (MODEL_UNAVAILABLE_RE.test(message)) return "unavailable";
	if (credentialRejected || status === 0 || status === 401) return "unknown";
	if (status === 403) return "blocked";
	if (status >= 200 && status < 500) return "available";
	return "unknown";
}

/**
 * Probe one wire endpoint with an empty message list to verify credentials without spending tokens.
 * @param {{ baseURL: string, api: string, model: string, timeoutMs: number, headers: Record<string, string> }} input
 */
export async function probeWireCredential({ baseURL, api, model, timeoutMs, headers }) {
	const url = `${wireBase(baseURL)}/${completionPath(api)}`;
	let res;
	try {
		res = await fetch(url, {
			method: "POST",
			headers: { "content-type": "application/json", accept: "application/json", ...headers },
			body: JSON.stringify(probeBody(api, model)),
			signal: AbortSignal.timeout(timeoutMs)
		});
	} catch (error) {
		return { ok: false, status: 0, api, model, detail: error instanceof Error ? error.message : String(error), availability: "unknown" };
	}
	const text = await responseText(res).catch(() => "");
	let parsed = null;
	try { parsed = JSON.parse(text); } catch { /* non-JSON body */ }
	const message = String(parsed?.error?.message ?? parsed?.message ?? text.slice(0, 200));
	const authFailure = res.status === 401 || /invalid.?api.?key|autherror|unauthor|authentication/i.test(message);
	const availability = availabilityOf(res.status, message, authFailure);
	if (res.ok) return { ok: true, status: res.status, api, model, verdict: "accepted", detail: message, availability };
	if (authFailure) return { ok: false, status: res.status, api, model, verdict: "rejected", detail: message, availability };
	if (res.status === 400) return { ok: true, status: res.status, api, model, verdict: "accepted", detail: message, availability };
	if (res.status === 403) return { ok: true, status: res.status, api, model, verdict: "accepted", blocked: true, detail: message, availability };
	return { ok: false, status: res.status, api, model, verdict: "rejected", detail: message, availability };
}
