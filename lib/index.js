// @ts-check
/**
 * dsh-opendesign-connect — host half.
 * Registers standalone Coding Plan and API-wallet providers, model catalog routes,
 * account sign-in, quota/wallet/reset-card routes, the settings card and sidebar widget.
 *
 * Web routes: /config, /models-info, /models-update, /model-toggle, /models-check,
 * /test, /usage, /reset-cards, /reset-cards/use, /login/start, /login/status,
 * /login/cancel and /logout under /dsh-opendesign-connect/.
 * Chat commands: /opendesign-connect-refresh and /opendesign-connect-usage.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { credentialRef } from "./compat.js";
import {
	assertMutationRequest,
	createSettingsBinding,
	jsonResponse,
	mapLimit,
	mountClientBundle,
	probeWireCredential,
	readJsonBody,
	requireCredential as hostRequireCredential,
	resolveCredential,
	uiLocale,
	wireBase
} from "./host-helpers.js";
import { Config } from "./config-schema.js";
import { REGION_IDS, controlKeyRef, defaultBaseURL, normalizeRegion, parseRegion, runtimeKeyRef } from "./regions.js";
import {
	catalogEntryFields,
	composeModelEntry,
	enabledModelEntries,
	fetchLiveModels,
	fetchPlans,
	mergeCatalog,
	mergeModelStorage,
	modelEnabledByDefault,
	modelEntryForStorage,
	resolveEntry,
	selectionNeedsReselect,
	servedEntries
} from "./catalog.js";
import { OpenDesignAdapter } from "./adapter.js";
import { buildActivationUrl, fetchCurrentWorkspace, pollDeviceAuthorization, startDeviceAuthorization } from "./auth.js";
import { clearModelOrder, orderModelIds, readModelOrder, saveModelOrder } from "./model-order.js";
import { fetchOfficialModelLimits } from "./model-specs.js";
import { stripPluginPatchRows } from "./patch-cleanup.js";
import { classifyProbeAvailability } from "./probe.js";
import { readAccountQuota, windowLabel } from "./usage.js";
import {
	FINAL_STATUSES,
	clearPendingReset,
	fetchResetCards,
	newOperationId,
	operationOutcome,
	postResetCard,
	readPendingReset,
	readResetOperation,
	savePendingReset
} from "./reset-cards.js";

export { Config, WIRE_PROTOCOLS } from "./config-schema.js";

export const name = "dsh-opendesign-connect";

/**
 * Required services. `settings` is declared because the web routes and the
 * card read and write this plugin's namespace through `ctx.settings`; cordis
 * refuses that access unless the service is injected. `credentials`,
 * `attachments`, `configEditor` and `fs` stay optional and are reached through
 * `ctx.get`.
 */
export const inject = ["llm", "settings", "webServer", "commands"];

/** Settings namespace owned by this plugin. */
export const namespace = "dsh-opendesign-connect";

const NS = namespace;
/** How long a fetched live catalog is served before a card open refetches it. */
const CATALOG_TTL_MS = 5 * 60 * 1000;

/**
 * @param {import("@deepseek-ai/cordis").Context} ctx
 * @param {string} refName
 * @returns {Promise<string>}
 */
function requireCredential(ctx, refName) {
	return hostRequireCredential(ctx, refName, NS);
}

/** @param {string} api @param {string} apiKey */
function authHeadersFor(api, apiKey) {
	return api === "anthropic-messages"
		? { authorization: `Bearer ${apiKey}`, "anthropic-version": "2023-06-01" }
		: { authorization: `Bearer ${apiKey}` };
}

function probeCredential({ baseURL, apiKey, api, model, timeoutMs }) {
	return probeWireCredential({
		baseURL,
		api,
		model,
		timeoutMs,
		headers: authHeadersFor(api, apiKey)
	}).then(classifyProbeAvailability);
}

/**
 * @param {import("@deepseek-ai/cordis").Context} ctx
 * @param {Record<string, unknown>} rawConfig - loader entry config.
 */
export function apply(ctx, rawConfig = {}) {
	const { resolved, attach, updateOwnConfig } = createSettingsBinding(ctx, { ns: NS, Config, rawConfig });
	const regionOf = (config) => normalizeRegion(config.region);
	const controlRefOf = (config) => controlKeyRef(regionOf(config));
	const runtimeRefOf = (config) => runtimeKeyRef(regionOf(config), config.apiKeyEnv);
	const regionBaseURL = (config, region) => region === "cn" ? config.cnBaseURL : config.interBaseURL;
	const regionEnabled = (config, region) => region === "cn" ? config.cnEnabled === true : config.interEnabled === true;
	const regionShowUsage = (config, region) => region === "cn" ? config.cnShowUsage !== false : config.interShowUsage !== false;
	const regionModels = (config, region) => Array.isArray(region === "cn" ? config.cnModels : config.models) ? (region === "cn" ? config.cnModels : config.models) : [];
	const regionModelSource = (config, region) => typeof (region === "cn" ? config.cnModelSource : config.modelSource) === "string" ? (region === "cn" ? config.cnModelSource : config.modelSource) : "selected";
	const regionInputOf = (value, fallback) => {
		if (value === undefined || value === null) return fallback;
		const region = parseRegion(value);
		if (region === null) throw new Error(`region must be one of ${REGION_IDS.join(", ")}`);
		return region;
	};
	const modelsOf = (config) => regionModels(config, regionOf(config));
	const modelSourceOf = (config) => regionModelSource(config, regionOf(config));
	/**
	 * Ask the public model catalog for each live model's declared maximum output
	 * and put it on the catalog entry. The gateway's own `max_completion_tokens`
	 * is only its default output budget, not the model's maximum.
	 * @param {{ catalog: Map<string, Record<string, any>>, liveIds: string[] }} merged
	 */
	const applyOfficialModelLimits = async (merged) => {
		const limits = await fetchOfficialModelLimits({ modelIds: merged.liveIds }).catch(() => new Map());
		for (const [id, maxTokens] of limits) {
			const entry = merged.catalog.get(id);
			if (entry === undefined) continue;
			entry.maxTokens = maxTokens;
			entry.maxTokensSource = "official";
		}
		return limits;
	};
	/** @type {Map<string, Promise<any>>} */
	const maxTokensSyncInflight = new Map();
	/**
	 * Persist official maximum-output values for the already enabled models of
	 * one station. Only values successfully read from the official catalog are
	 * written, so a failed fetch can never replace a good value with a lower
	 * gateway budget.
	 * @param {any} config
	 * @param {"cn"|"inter"} region
	 * @param {Map<string, number>} officialLimits
	 */
	const syncOfficialMaxTokens = (config, region, officialLimits) => {
		const current = regionModels(config, region);
		if (current.length === 0 || officialLimits.size === 0) return Promise.resolve(config);
		const key = `${region}|${regionBaseURL(config, region)}`;
		const pending = maxTokensSyncInflight.get(key);
		if (pending !== undefined) return pending;
		const task = (async () => {
			let changed = false;
			const entries = current.map((entry) => {
				const official = officialLimits.get(entry.id);
				if (typeof official === "number" && official > 0 && entry.maxTokens !== official) {
					changed = true;
					return { ...entry, maxTokens: official };
				}
				return entry;
			});
			if (!changed) return config;
			try {
				const next = await updateOwnConfig(region === "cn" ? { cnModels: entries } : { models: entries });
				notifyModelsUpdated(next);
				return next;
			} catch {
				return config;
			}
		})();
		maxTokensSyncInflight.set(key, task);
		const cleanup = () => {
			if (maxTokensSyncInflight.get(key) === task) maxTokensSyncInflight.delete(key);
		};
		task.then(cleanup, cleanup);
		return task;
	};
	const accountEmailOf = (config) => regionOf(config) === "cn" ? config.cnAccountEmail : config.accountEmail;
	const workspaceIdFor = (config, region) => region === "cn" ? config.cnWorkspaceId : config.workspaceId;
	const workspaceIdOf = (config) => workspaceIdFor(config, regionOf(config));
	const regionAccountStatus = async (config, region) => {
		const [controlKey, runtimeKey] = await Promise.all([
			resolveCredential(ctx, controlKeyRef(region)),
			resolveCredential(ctx, runtimeKeyRef(region, config.apiKeyEnv))
		]);
		return {
			region,
			accountConfigured: controlKey !== undefined,
			keyConfigured: runtimeKey !== undefined,
			enabled: regionEnabled(config, region),
			accountEmail: region === "cn" ? config.cnAccountEmail : config.accountEmail,
			workspaceId: workspaceIdFor(config, region),
			baseURL: region === "cn" ? config.cnBaseURL : config.interBaseURL
		};
	};
	const accountPatch = (region, email, workspaceId) => region === "cn" ? { cnAccountEmail: email, cnWorkspaceId: workspaceId } : { accountEmail: email, workspaceId };
	const connectionTestOf = (config) => regionOf(config) === "cn" ? { state: config.cnConnectionTestState, error: config.cnConnectionTestError, baseURL: config.cnConnectionTestBaseURL } : { state: config.connectionTestState, error: config.connectionTestError, baseURL: config.connectionTestBaseURL };
	const connectionTestPatch = (region, state, error, baseURL) => region === "cn" ? { cnConnectionTestState: state, cnConnectionTestError: error, cnConnectionTestBaseURL: baseURL } : { connectionTestState: state, connectionTestError: error, connectionTestBaseURL: baseURL };
	const providerRouteFor = (config, region) => {
		const base = typeof config.providerRoute === "string" && config.providerRoute.length > 0 ? config.providerRoute : "opendesign-go";
		const root = base.endsWith("-cn") || base.endsWith("-inter") ? base.replace(/-(cn|inter)$/, "") : base;
		return region === "cn" ? `${root}-cn` : `${root}-inter`;
	};
	const providerApiRouteFor = (config, region) => `${providerRouteFor(config, region)}-api`;
	const effectiveConfigOf = (config, region = regionOf(config)) => ({
		...config,
		providerRoute: providerRouteFor(config, region),
		models: regionModels(config, region),
		modelSource: regionModelSource(config, region),
		baseURL: regionBaseURL(config, region),
		apiKeyEnv: runtimeKeyRef(region, config.apiKeyEnv),
		accountEmail: region === "cn" ? config.cnAccountEmail : config.accountEmail,
		workspaceId: workspaceIdFor(config, region),
		enabled: regionEnabled(config, region)
	});

	// ── live metadata (authenticated gateway list + public pricing catalog) ──
	/** @type {Map<string, Record<string, any>>} */
	let plans = new Map();
	/** @type {string|null} */
	let plansError = null;
	let plansAt = 0;
	/** @type {"inter"|"cn"} */
	let plansRegion = "inter";
	/** @type {Map<string, Record<string, any>>} */
	let catalog = new Map();
	/** @type {string[]} */
	let liveIds = [];
	/** @type {string[]} */
	let mediaIds = [];
	/** @type {string|null} */
	let liveError = null;
	let liveAt = 0;
	/** @type {string|null} */
	let catalogBase = null;
	/** @type {"inter"|"cn"} */
	let catalogRegion = "inter";
	/** @type {Promise<void>|null} */
	let catalogInflight = null;
	/** @type {string|null} */
	let catalogInflightKey = null;
	let catalogEpoch = 0;

	const notifyModelsUpdated = (configOverride) => {
		const config = configOverride ?? resolved();
		if (typeof ctx.emit !== "function") return;
		for (const region of REGION_IDS) for (const provider of [providerRouteFor(config, region), providerApiRouteFor(config, region)]) if (typeof provider === "string" && provider.length > 0) ctx.emit("llm/models-updated", provider);
	};

	/** Tier labels discovered from the account billing endpoint, used for display names. */
	const regionTiers = new Map();
	/** Per-region billing capabilities discovered from the usage endpoint. */
	/** @type {Map<string, { tier: string, hasPlan: boolean, hasApi: boolean }>} */
	const regionBilling = new Map();
	const displayTier = (tier) => typeof tier === "string" && tier.length > 0 ? tier.charAt(0).toUpperCase() + tier.slice(1) : "";
	const apiProviderDisplayName = (region) => `OpenDesign API ${region === "cn" ? "国内站" : "国际站"}`;
	const providerDisplayName = (region) => {
		const state = regionBilling.get(region);
		if (state !== undefined && state.hasApi && !state.hasPlan) return apiProviderDisplayName(region);
		const tier = displayTier(regionTiers.get(region));
		return `OpenDesign${tier.length > 0 ? ` ${tier}` : ""} ${region === "cn" ? "国内站" : "国际站"}`;
	};
	let refreshProviderNames = () => {};
	const rememberRegionTier = (region, quota) => {
		const raw = quota !== null && typeof quota === "object" && typeof quota.tier === "string" && quota.tier.length > 0 ? quota.tier : "";
		const windows = quota !== null && typeof quota === "object" && quota.ok === true && Array.isArray(quota.windows) ? quota.windows : [];
		const wallet = quota !== null && typeof quota === "object" && quota.wallet !== null && typeof quota.wallet === "object" ? quota.wallet : null;
		const hasPlan = windows.length > 0;
		const hasApi = wallet !== null && (
			(typeof wallet.balanceUsd === "number" && Number.isFinite(wallet.balanceUsd) && wallet.balanceUsd !== 0)
			|| (typeof wallet.balanceCny === "number" && Number.isFinite(wallet.balanceCny) && wallet.balanceCny !== 0)
		);
		const previous = regionBilling.get(region);
		if (raw.length > 0) regionTiers.set(region, raw);
		else regionTiers.delete(region);
		if (previous !== undefined && previous.tier === raw && previous.hasPlan === hasPlan && previous.hasApi === hasApi) return;
		regionBilling.set(region, { tier: raw, hasPlan, hasApi });
		refreshProviderNames();
		notifyModelsUpdated(resolved());
	};
	const ensureRegionTier = async (region) => {
		if (regionBilling.has(region)) return;
		const config = resolved();
		const controlKey = await resolveCredential(ctx, controlKeyRef(region));
		if (controlKey === undefined) return;
		try {
			const quota = await readAccountQuota({ controlKey, workspaceId: workspaceIdFor(config, region), locale: uiLocale(ctx), region });
			rememberRegionTier(region, quota);
		} catch {
			// Tier is display-only; model loading must not fail because billing metadata is unavailable.
		}
	};

	/** Invalid model id recorded only to make the composer require a new model choice. */
	const RESELECT_MODEL_ID = "__opendesign_go_reselect__";
	const invalidateSessionsMissingEffort = (configOverride) => {
		const config = configOverride ?? resolved();
		const agents = typeof ctx.get === "function" ? ctx.get("agents") : undefined;
		if (agents === undefined || typeof agents.list !== "function") return;
		for (const region of REGION_IDS) {
			const models = regionModels(config, region);
			const providers = [providerRouteFor(config, region), providerApiRouteFor(config, region)];
			const enabled = regionEnabled(config, region);
			for (const agent of agents.list()) {
				const header = agent?.session?.header;
				if (header?.origin === "subagent" || header?.parentSession !== undefined) continue;
				const selection = typeof agent?.model?.current === "function" ? agent.model.current() : undefined;
				if (selection === undefined || !providers.includes(selection.provider)) continue;
				if (enabled && !selectionNeedsReselect(selection, selection.provider, models)) continue;
				try {
					// Point the Session at a model id absent from the catalog so DSH shows
					// "Select model" and the user chooses a model/effort from scratch.
					agent.model.select({ provider: selection.provider, model: RESELECT_MODEL_ID });
				} catch (error) {
					ctx.logger?.warn?.(`dsh-opendesign-connect: could not reset the selected model of session ${String(agent?.id ?? "unknown")}: ${error instanceof Error ? error.message : String(error)}`);
				}
			}
		}
	};

	const refreshCatalog = ({ force = false } = {}) => {
		const config = resolved();
		const region = regionOf(config);
		const key = `${region}|${config.baseURL}`;
		if (catalogInflight !== null && catalogInflightKey === key) return catalogInflight;
		const fresh = liveIds.length > 0 && catalogBase === config.baseURL && catalogRegion === region && Date.now() - liveAt < CATALOG_TTL_MS;
		if (!force && fresh) return Promise.resolve();
		const epoch = ++catalogEpoch;
		const task = (async () => {
			try {
				// Models are fetched only after an OpenDesign account is configured for
				// this service station. An unauthenticated card or chat picker must not
				// probe the gateway or the public plan catalog beforehand.
				const accountKey = await resolveCredential(ctx, controlRefOf(config));
				if (epoch !== catalogEpoch) return;
				if (accountKey === undefined) {
					liveError = `no OpenDesign account ${controlRefOf(config)} is configured yet — sign in to load models`;
					liveIds = [];
					mediaIds = [];
					catalog = new Map();
					liveAt = 0;
					catalogBase = config.baseURL;
					catalogRegion = region;
					return;
				}
				const key = await resolveCredential(ctx, runtimeRefOf(config));
				if (epoch !== catalogEpoch) return;
				if (key === undefined) {
					liveError = `no credential ${runtimeRefOf(config)} is stored yet — sign in with an OpenDesign account on this card`;
					liveIds = [];
					mediaIds = [];
					catalogBase = config.baseURL;
					catalogRegion = region;
					return;
				}
				const wantPlans = force || plansRegion !== region || plans.size === 0 || Date.now() - plansAt > 86400000;
				const [rowsResult, planResult] = await Promise.all([
					fetchLiveModels(config.baseURL, key, { timeoutMs: config.timeoutMs, retries: config.retries })
						.then((rows) => ({ rows, error: null }))
						.catch((error) => ({ rows: null, error: error instanceof Error ? error.message : String(error) })),
					wantPlans
						? fetchPlans({ region, timeoutMs: Math.max(config.timeoutMs, 20000) })
						: Promise.resolve({ models: plans, plans: [], error: plansError })
				]);
				if (epoch !== catalogEpoch) return;
				if (rowsResult.rows === null) {
					liveError = rowsResult.error ?? "gateway /models failed";
					liveAt = 0;
					catalogBase = null;
					return;
				}
				if (wantPlans) {
					plans = planResult.models;
					plansError = planResult.error;
					plansAt = Date.now();
					plansRegion = region;
				}
				const merged = mergeCatalog(rowsResult.rows, plans);
				const officialLimits = await applyOfficialModelLimits(merged);
				catalog = merged.catalog;
				liveIds = merged.liveIds;
				mediaIds = merged.mediaIds;
				catalogBase = config.baseURL;
				catalogRegion = region;
				liveAt = Date.now();
				liveError = null;
				const syncedConfig = await syncOfficialMaxTokens(config, region, officialLimits);
				notifyModelsUpdated(syncedConfig);
			} catch (error) {
				// A credential service that throws, or any unexpected failure of the
				// metadata path, must leave the route serving the stored entries
				// instead of rejecting an unawaited promise.
				if (epoch === catalogEpoch) {
					liveError = error instanceof Error ? error.message : String(error);
					liveAt = 0;
					catalogBase = null;
					ctx.logger.warn(`dsh-opendesign-connect: live catalog refresh failed (${liveError})`);
				}
			}
		})().finally(() => {
			if (catalogInflight === task) {
				catalogInflight = null;
				catalogInflightKey = null;
			}
		});
		catalogInflight = task;
		catalogInflightKey = key;
		return task;
	};

	/**
	 * Per-station live catalog used by the settings panels. The chat adapter
	 * keeps its own active-station cache above; this one lets both station
	 * panels show and edit their own model lists without switching the active
	 * model route.
	 * @type {Map<string, {catalog: Map<string, Record<string, any>>, liveIds: string[], mediaIds: string[], plans: Map<string, Record<string, any>>, plansError: string|null, error: string|null, at: number}>}
	 */
	const regionCatalogCache = new Map();
	const loadRegionCatalog = async (config, region, { force = false } = {}) => {
		const baseURL = regionBaseURL(config, region);
		const cacheKey = `${region}|${baseURL}`;
		const cached = regionCatalogCache.get(cacheKey);
		if (!force && cached !== undefined && cached.at > 0 && Date.now() - cached.at < CATALOG_TTL_MS) return cached;
		const empty = (error) => ({
			catalog: new Map(),
			liveIds: [],
			mediaIds: [],
			plans: new Map(),
			plansError: null,
			error,
			at: 0
		});
		const accountKey = await resolveCredential(ctx, controlKeyRef(region));
		if (accountKey === undefined) {
			const entry = empty(`no OpenDesign account ${controlKeyRef(region)} is configured yet — sign in to load models`);
			regionCatalogCache.set(cacheKey, entry);
			return entry;
		}
		const runtimeKey = await resolveCredential(ctx, runtimeKeyRef(region, config.apiKeyEnv));
		if (runtimeKey === undefined) {
			const entry = empty(`no credential ${runtimeKeyRef(region, config.apiKeyEnv)} is stored yet — sign in with an OpenDesign account on this card`);
			regionCatalogCache.set(cacheKey, entry);
			return entry;
		}
		try {
			const [rowsResult, planResult] = await Promise.all([
				fetchLiveModels(baseURL, runtimeKey, { timeoutMs: config.timeoutMs, retries: config.retries })
					.then((rows) => ({ rows, error: null }))
					.catch((error) => ({ rows: null, error: error instanceof Error ? error.message : String(error) })),
				fetchPlans({ region, timeoutMs: Math.max(config.timeoutMs, 20000) })
					.catch((error) => ({ models: new Map(), plans: [], error: error instanceof Error ? error.message : String(error) }))
			]);
			if (rowsResult.rows === null) {
				const entry = empty(rowsResult.error ?? "gateway /models failed");
				regionCatalogCache.set(cacheKey, entry);
				return entry;
				}
				const merged = mergeCatalog(rowsResult.rows, planResult.models ?? new Map());
				const officialLimits = await applyOfficialModelLimits(merged);
				const entry = {
				catalog: merged.catalog,
				liveIds: merged.liveIds,
				mediaIds: merged.mediaIds,
				plans: planResult.models ?? new Map(),
				plansError: planResult.error ?? null,
				error: null,
				at: Date.now()
				};
				regionCatalogCache.set(cacheKey, entry);
				await syncOfficialMaxTokens(config, region, officialLimits);
				return entry;
		} catch (error) {
			const entry = empty(error instanceof Error ? error.message : String(error));
			regionCatalogCache.set(cacheKey, entry);
			return entry;
		}
	};

	/**
	 * Catalog data for a model config write. When every submitted id is already
	 * stored, reuse the current snapshot instead of refetching the live list and
	 * plans; only new ids need the gateway catalog.
	 */
	const catalogForWrite = async (config, region, needsLiveCatalog) => {
		if (needsLiveCatalog) {
			if (region === regionOf(config)) {
				await refreshCatalog({ force: false });
				const entry = { catalog, liveIds, mediaIds, plans, plansError, error: liveError, at: liveAt };
				regionCatalogCache.set(`${region}|${regionBaseURL(config, region)}`, entry);
				return entry;
			}
			return loadRegionCatalog(config, region);
		}
		if (region === regionOf(config)) return { catalog, liveIds, mediaIds, plans, plansError, error: liveError, at: liveAt };
		return regionCatalogCache.get(`${region}|${regionBaseURL(config, region)}`) ?? {
			catalog: new Map(),
			liveIds: [],
			mediaIds: [],
			plans: new Map(),
			plansError: null,
			error: null,
			at: 0
		};
	};

	// ── the adapters (one per service station) ─────────────────────────────
	const regionCatalogSnapshot = (region) => {
		const config = resolved();
		const baseURL = regionBaseURL(config, region);
		return regionCatalogCache.get(`${region}|${baseURL}`) ?? {
			catalog: new Map(),
			liveIds: [],
			mediaIds: [],
			plans: new Map(),
			plansError: null,
			error: null,
			at: 0
		};
	};
	const makeAdapter = (region, apiMode = false) => new OpenDesignAdapter({
		options: () => {
			const config = effectiveConfigOf(resolved(), region);
			return apiMode ? { ...config, providerRoute: providerApiRouteFor(resolved(), region) } : config;
		},
		resolveApiKey: (ref) => requireCredential(ctx, typeof ref === "string" && ref.length > 0 ? ref : runtimeKeyRef(region, resolved().apiKeyEnv)),
		resolveAttachments: () => ctx.get("attachments"),
		metadata: () => regionCatalogSnapshot(region).catalog,
		liveIds: () => regionCatalogSnapshot(region).liveIds,
		loadMetadata: async () => {
			if (!regionEnabled(resolved(), region)) return;
			await Promise.all([
				loadRegionCatalog(resolved(), region, { force: false }),
				ensureRegionTier(region)
			]);
		},
		providerName: () => apiMode ? apiProviderDisplayName(region) : providerDisplayName(region)
	});
	const adapterCn = makeAdapter("cn");
	const adapterInter = makeAdapter("inter");
	const adapterCnApi = makeAdapter("cn", true);
	const adapterInterApi = makeAdapter("inter", true);

	const createRegionRegistrar = (region, adapter) => {
		let registration = null;
		let retryTimer;
		const stopRetry = () => {
			if (retryTimer !== undefined) {
				clearInterval(retryTimer);
				retryTimer = undefined;
			}
		};
		const route = () => providerRouteFor(resolved(), region);
		const tryRegister = () => {
			const nextRoute = route();
			if (registration === null) {
				try {
					registration = ctx.llm.registerAdapter([nextRoute], adapter);
				} catch (error) {
					if (/** @type {any} */ (error)?.code === "DUPLICATE_ADAPTER") {
						if (retryTimer === undefined) {
							ctx.logger.warn(`${NS}: route "${nextRoute}" is currently owned by another adapter — retrying every 30 s`);
							retryTimer = setInterval(() => {
								try {
									tryRegister();
								} catch {
									// keep retrying; the warning above explains the state
								}
							}, 30000);
							retryTimer.unref?.();
						}
						return;
					}
					throw error;
				}
				stopRetry();
				return;
			}
			registration.replace([nextRoute]);
		};
		const refresh = () => {
			if (registration === null) {
				tryRegister();
				return;
			}
			try {
				registration.replace([route()]);
			} catch (error) {
				ctx.logger.warn(`${NS}: could not refresh provider name for ${region}: ${error instanceof Error ? error.message : String(error)}`);
			}
		};
		ctx.effect(() => () => stopRetry(), `${NS}:${region}: adapter retry cleanup`);
		tryRegister();
		return { tryRegister, refresh, stopRetry };
	};
	const createApiRegistrar = (region, adapter) => {
		let registration = null;
		let retryTimer;
		const stopRetry = () => {
			if (retryTimer !== undefined) {
				clearInterval(retryTimer);
				retryTimer = undefined;
			}
		};
		const route = () => providerApiRouteFor(resolved(), region);
		const active = () => {
			const state = regionBilling.get(region);
			return state !== undefined && state.hasPlan && state.hasApi;
		};
		const tryRegister = () => {
			if (!active()) {
				if (registration !== null) {
					try {
						registration.replace([]);
						registration = null;
					} catch (error) {
						ctx.logger?.warn?.(`${NS}: could not release API provider for ${region}: ${error instanceof Error ? error.message : String(error)}`);
					}
					stopRetry();
				}
				return;
			}
			const nextRoute = route();
			if (registration === null) {
				try {
					registration = ctx.llm.registerAdapter([nextRoute], adapter);
				} catch (error) {
					if (/** @type {any} */ (error)?.code === "DUPLICATE_ADAPTER") {
						if (retryTimer === undefined) {
							ctx.logger.warn(`${NS}: API route "${nextRoute}" is currently owned by another adapter — retrying every 30 s`);
							retryTimer = setInterval(() => {
								try {
									tryRegister();
								} catch {
									// keep retrying; the warning above explains the state
								}
							}, 30000);
							retryTimer.unref?.();
						}
						return;
					}
					throw error;
				}
				stopRetry();
				return;
			}
			registration.replace([nextRoute]);
		};
		const refresh = () => {
			try {
				tryRegister();
			} catch (error) {
				ctx.logger.warn(`${NS}: could not refresh API provider for ${region}: ${error instanceof Error ? error.message : String(error)}`);
			}
		};
		ctx.effect(() => () => stopRetry(), `${NS}:${region}: api adapter retry cleanup`);
		tryRegister();
		return { tryRegister, refresh, stopRetry };
	};
	const registrarCn = createRegionRegistrar("cn", adapterCn);
	const registrarInter = createRegionRegistrar("inter", adapterInter);
	const registrarCnApi = createApiRegistrar("cn", adapterCnApi);
	const registrarInterApi = createApiRegistrar("inter", adapterInterApi);
	refreshProviderNames = () => {
		registrarCn.refresh();
		registrarInter.refresh();
		registrarCnApi.refresh();
		registrarInterApi.refresh();
	};
	attach(() => {
		registrarCn.tryRegister();
		registrarInter.tryRegister();
		registrarCnApi.tryRegister();
		registrarInterApi.tryRegister();
		invalidateSessionsMissingEffort(resolved());
	});
	invalidateSessionsMissingEffort(resolved());

	// ── web routes ─────────────────────────────────────────────────────────

	/**
	 * The card's display fields for one model, from the catalog where possible.
	 * @param {string} id
	 * @param {Record<string, unknown>|undefined} stored - the configured entry.
	 * @returns {Record<string, unknown>}
	 */
	const modelRow = (id, stored, configOverride, regionOverride, catalogOverride) => {
		const config = configOverride ?? resolved();
		const region = regionOverride ?? regionOf(config);
		const catalogMap = catalogOverride ?? catalog;
		const resolvedEntry = resolveEntry(id, stored, catalogMap);
		const api = resolvedEntry.api ?? stored?.api ?? config.defaultApi;
		const multiplier = resolvedEntry.multiplier ?? resolvedEntry.creditMultiplier;
		return {
			id,
			...(resolvedEntry.name !== undefined ? { name: resolvedEntry.name } : {}),
			...(resolvedEntry.contextWindow !== undefined ? { contextWindow: resolvedEntry.contextWindow } : {}),
			...(resolvedEntry.maxTokens !== undefined ? { maxTokens: resolvedEntry.maxTokens } : {}),
			...(Array.isArray(resolvedEntry.input) ? { input: [...resolvedEntry.input] } : {}),
			...(resolvedEntry.reasoning !== undefined ? { reasoning: resolvedEntry.reasoning } : {}),
			...(Array.isArray(resolvedEntry.availableEfforts) ? { efforts: [...resolvedEntry.availableEfforts] } : {}),
			// Omit selectedEfforts until the user edits this model, so refreshed
			// official levels stay selected by default for untouched models.
			...(Array.isArray(stored?.selectedEfforts) ? { selectedEfforts: [...stored.selectedEfforts] } : {}),
			...(typeof resolvedEntry.defaultEffort === "string" && resolvedEntry.defaultEffort.length > 0 ? { defaultEffort: resolvedEntry.defaultEffort } : {}),
			...(resolvedEntry.offWire !== undefined && resolvedEntry.offWire !== null ? { offWire: resolvedEntry.offWire } : {}),
			...(typeof api === "string" && api.length > 0 ? { api } : {}),
			...(resolvedEntry.kind !== undefined ? { kind: resolvedEntry.kind } : {}),
			...(resolvedEntry.creditMultiplier !== undefined ? { creditMultiplier: resolvedEntry.creditMultiplier } : {}),
			...(multiplier !== undefined ? { multiplier } : {}),
			...(resolvedEntry.tierAvailability !== undefined ? { tierAvailability: resolvedEntry.tierAvailability } : {}),
			enabled: modelEnabledByDefault(stored, regionModelSource(config, region), regionModels(config, region).length),
			...(stored !== undefined ? { configured: true } : { configured: false })
		};
	};

	/**
	 * Compose model entries for saved preferences or a refreshed id list. New entries get
	 * fresh catalog facts and the route default protocol; existing entries keep
	 * their stored overrides (per-model wire, capacities, custom fields) so a
	 * selection change or sync never silently rewrites a mixed-protocol setup.
	 */
	const buildModelEntries = (items, existing, catalogOverride) => {
		const catalogMap = catalogOverride ?? catalog;
		const previous = new Map(existing.map((entry) => [entry.id, entry]));
		return items.map((item) => {
			const id = typeof item === "string" ? item : item.id;
			const stored = previous.get(id);
			const fresh = catalogEntryFields(id, catalogMap, stored?.api ?? resolved().defaultApi);
			const composed = composeModelEntry(fresh, stored, item);
			const official = catalogMap.get(id);
			if (official?.maxTokensSource === "official" && typeof official.maxTokens === "number" && official.maxTokens > 0) {
				composed.maxTokens = official.maxTokens;
			}
			return composed;
		});
	};

	/** Live ids in configuration order first, then newly discovered live ids. */
	const orderedLiveIds = (existing, liveIdsOverride) => {
		const livePool = liveIdsOverride ?? liveIds;
		const seen = new Set();
		const ids = [];
		for (const entry of existing) {
			if (livePool.includes(entry.id) && !seen.has(entry.id)) {
				seen.add(entry.id);
				ids.push(entry.id);
			}
		}
		for (const id of livePool) {
			if (!seen.has(id)) {
				seen.add(id);
				ids.push(id);
			}
		}
		return ids;
	};

	/** Everything the card needs in one payload. */
	const modelsInfoPayload = async (configOverride) => {
		const config = configOverride ?? resolved();
		const models = modelsOf(config);
		const served = servedEntries(models, modelSourceOf(config), liveIds);
		const configuredById = new Map(models.map((entry) => [entry.id, /** @type {Record<string, unknown>} */ (entry)]));
		const liveSet = new Set(liveIds);
		const candidateIds = [];
		for (const entry of models) {
			// If the live catalog is not available yet, keep showing the configured
			// models instead of returning an empty candidate list.
			if ((liveSet.has(entry.id) || liveIds.length === 0) && !candidateIds.includes(entry.id)) candidateIds.push(entry.id);
		}
		for (const id of liveIds) {
			if (!candidateIds.includes(id)) candidateIds.push(id);
		}
		return {
			ok: true,
			providerRoute: config.providerRoute,
			region: regionOf(config),
			baseURL: config.baseURL,
			defaultApi: config.defaultApi,
			modelSource: modelSourceOf(config),
			apiKeyEnv: runtimeRefOf(config),
			keyConfigured: (await resolveCredential(ctx, runtimeRefOf(config))) !== undefined,
			served: served.map((entry) => modelRow(entry.id, entry, config)),
			candidates: candidateIds.map((id) => modelRow(id, configuredById.get(id), config)),
			media: mediaIds.map((id) => {
				const entry = catalog.get(id) ?? {};
				return { id, name: entry.name ?? id, kind: entry.kind ?? "media" };
			}),
			configured: models.map((entry) => modelRow(entry.id, entry, config)),
			stale: liveIds.length > 0 && Date.now() - liveAt > CATALOG_TTL_MS,
			catalogAt: liveAt === 0 ? null : liveAt,
			error: liveError,
			plansError
		};
	};

	/** One station's settings-panel payload built from its own catalog entry. */
	const modelsInfoPayloadForRegion = async (config, region, entry) => {
		const models = regionModels(config, region);
		const source = regionModelSource(config, region);
		const served = servedEntries(models, source, entry.liveIds);
		const configuredById = new Map(models.map((item) => [item.id, /** @type {Record<string, unknown>} */ (item)]));
		const liveSet = new Set(entry.liveIds);
		const candidateIds = [];
		for (const item of models) {
			if ((liveSet.has(item.id) || entry.liveIds.length === 0) && !candidateIds.includes(item.id)) candidateIds.push(item.id);
		}
		for (const id of entry.liveIds) {
			if (!candidateIds.includes(id)) candidateIds.push(id);
		}
		const orderedCandidateIds = orderModelIds(candidateIds, await readModelOrder(region));
		return {
			ok: true,
			providerRoute: config.providerRoute,
			region,
			baseURL: regionBaseURL(config, region),
			defaultApi: config.defaultApi,
			modelSource: source,
			apiKeyEnv: runtimeKeyRef(region, config.apiKeyEnv),
			keyConfigured: (await resolveCredential(ctx, runtimeKeyRef(region, config.apiKeyEnv))) !== undefined,
			served: served.map((item) => modelRow(item.id, item, config, region, entry.catalog)),
			candidates: orderedCandidateIds.map((id) => modelRow(id, configuredById.get(id), config, region, entry.catalog)),
			media: entry.mediaIds.map((id) => {
				const item = entry.catalog.get(id) ?? {};
				return { id, name: item.name ?? id, kind: item.kind ?? "media" };
			}),
			configured: models.map((item) => modelRow(item.id, item, config, region, entry.catalog)),
			stale: entry.liveIds.length > 0 && Date.now() - entry.at > CATALOG_TTL_MS,
			catalogAt: entry.at === 0 ? null : entry.at,
			error: entry.error,
			plansError: entry.plansError
		};
	};

	// Everything the card needs in one payload: the served set and the gateway's
	// full live list as editable candidates, plus staleness and the errors.
	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/models-info",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				const url = new URL(String(req.url ?? "/"), "http://127.0.0.1");
				const config = resolved();
				const requested = url.searchParams.get("region");
				const parsedRegion = parseRegion(requested);
				if (requested !== null && parsedRegion === null) {
					res.statusCode = 400;
					res.end(JSON.stringify({ ok: false, error: `region must be one of ${REGION_IDS.join(", ")}` }));
					return;
				}
				const region = parsedRegion ?? regionOf(config);
				const force = url.searchParams.get("force") === "1";
				let entry;
				if (region === regionOf(config)) {
					await refreshCatalog({ force });
					entry = { catalog, liveIds, mediaIds, plans, plansError, error: liveError, at: liveAt };
					regionCatalogCache.set(`${region}|${regionBaseURL(config, region)}`, entry);
				} else {
					entry = await loadRegionCatalog(config, region, { force });
				}
				res.end(JSON.stringify(await modelsInfoPayloadForRegion(resolved(), region, entry)));
			} catch (error) {
				res.statusCode = 502;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: models info route");

	// Credential/connectivity probe. The gateway's `/v1/models` is
	// AUTHENTICATED (`401 missing_api_key` without a key), so this is an honest
	// credential check that costs no tokens — unlike an inference probe.
	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/test",
		handler: async (req, res) => {
			jsonResponse(res);
			let requestValid = false;
			let region = regionOf(resolved());
			let baseURL = regionBaseURL(resolved(), region);
			const persistTest = async (state, error) => {
				try {
					await updateOwnConfig(connectionTestPatch(region, state, error, baseURL));
				} catch {
					// A successful/failed probe is still reported even if persisting the badge fails.
				}
			};
			try {
				assertMutationRequest(req);
				requestValid = true;
				const config = resolved();
				const body = await readJsonBody(req).catch(() => ({}));
				if (body?.region !== undefined && body?.region !== null && parseRegion(body.region) === null) {
					res.statusCode = 400;
					res.end(JSON.stringify({ ok: false, error: `region must be one of ${REGION_IDS.join(", ")}` }));
					return;
				}
				region = regionInputOf(body?.region, regionOf(config));
				const draftBase = typeof body.baseURL === "string" ? body.baseURL.trim() : "";
				baseURL = draftBase.length > 0 ? draftBase : regionBaseURL(config, region);
				// the runtime key stored by the account sign-in; there is no manual key input
				const key = await requireCredential(ctx, runtimeKeyRef(region, config.apiKeyEnv));
				const started = Date.now();
				const rows = await fetchLiveModels(baseURL, key, { timeoutMs: Math.max(config.timeoutMs, 15000), retries: 0 });
				const activePlans = plansRegion === region ? plans : (await fetchPlans({ region, timeoutMs: Math.max(config.timeoutMs, 20000) })).models;
				const merged = mergeCatalog(rows, activePlans);
				await persistTest("success", "");
				res.end(JSON.stringify({
					ok: true,
					baseURL,
					region,
					connectionTest: { state: "success", error: "", baseURL },
					apiKeyEnv: runtimeKeyRef(region, config.apiKeyEnv),
					models: merged.liveIds.length,
					media: merged.mediaIds.length,
					ms: Date.now() - started,
					via: `${wireBase(baseURL)}/models`
				}));
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				if (requestValid) {
					const current = resolved();
					const savedURL = baseURL === regionBaseURL(current, region);
					const accountReady = savedURL && (await resolveCredential(ctx, controlKeyRef(region)).catch(() => undefined)) !== undefined;
					if (accountReady) await persistTest("error", message);
				}
				res.statusCode = 502;
				res.end(JSON.stringify({
					ok: false,
					error: message,
					connectionTest: { state: "error", error: message, baseURL }
				}));
			}
		}
	}), "dsh-opendesign-connect: connection test route");

	// Persist enabled model entries and reasoning-level selections. Disabled
	// models are removed from the stored list instead of being saved disabled.
	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/models-update",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				assertMutationRequest(req);
				const config = resolved();
				const body = await readJsonBody(req);
				const region = regionInputOf(body?.region, regionOf(config));
				const models = regionModels(config, region);
				const items = Array.isArray(body.models)
					? body.models.filter((item) => item !== null && typeof item === "object" && typeof item.id === "string" && item.id.length > 0)
					: null;
				if (items === null) throw new Error("models must be an array of model preferences");
				const seen = new Set();
				for (const item of items) {
					if (seen.has(item.id)) throw new Error(`duplicate model id: ${item.id}`);
					seen.add(item.id);
				}
				const enabledItems = items
					.filter((item) => item.enabled !== false)
					.map((item) => ({ ...item, enabled: true }));
				const existingIds = new Set(models.map((entry) => entry.id));
				const entry = await catalogForWrite(config, region, enabledItems.some((item) => !existingIds.has(item.id)));
				for (const item of enabledItems) {
					if (!entry.liveIds.includes(item.id) && !existingIds.has(item.id)) {
						throw new Error(`the gateway does not list: ${item.id} — press "refresh" first`);
					}
				}
				const enabledEntries = buildModelEntries(enabledItems, models, entry.catalog);
				const entries = mergeModelStorage(items, models, enabledEntries);
				const next = await updateOwnConfig(region === "cn"
					? { cnModels: entries, cnModelSource: "selected" }
					: { models: entries, modelSource: "selected" });
				invalidateSessionsMissingEffort(next);
				notifyModelsUpdated(next);
				res.end(JSON.stringify(await modelsInfoPayloadForRegion(next, region, entry)));
			} catch (error) {
				res.statusCode = 400;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: models update route");

	// Toggle one model: enabling stores its complete entry, disabling removes the
	// whole entry. Only enabled models are persisted.
	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/model-toggle",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				assertMutationRequest(req);
				const config = resolved();
				const body = await readJsonBody(req);
				const region = regionInputOf(body?.region, regionOf(config));
				const models = regionModels(config, region);
				const id = typeof body.id === "string" ? body.id : "";
				if (id.length === 0) throw new Error("id is required");
				if (typeof body.enabled !== "boolean") throw new Error("enabled must be a boolean");
				const requestedEfforts = Array.isArray(body.selectedEfforts)
					? [...new Set(body.selectedEfforts.filter((level) => typeof level === "string" && level.length > 0))]
					: undefined;
				const requestedDefaultEffort = body.defaultEffort === null
					? null
					: typeof body.defaultEffort === "string" && body.defaultEffort.length > 0
						? body.defaultEffort
						: undefined;
				const existing = models.find((entry) => entry.id === id);
				const active = enabledModelEntries(models);
				let entries;
				if (body.enabled) {
					let target;
					if (existing !== undefined) {
						target = modelEntryForStorage(existing);
						if (requestedEfforts !== undefined) target = { ...target, selectedEfforts: requestedEfforts };
						if (requestedDefaultEffort === null) {
							const { defaultEffort: _removed, ...rest } = target;
							target = rest;
						} else if (requestedDefaultEffort !== undefined) {
							target = { ...target, defaultEffort: requestedDefaultEffort };
						}
					} else {
						const entry = await catalogForWrite(config, region, true);
						if (!entry.liveIds.includes(id)) {
							throw new Error(`the gateway does not list: ${id} — press "refresh" first`);
						}
						target = modelEntryForStorage(composeModelEntry(catalogEntryFields(id, entry.catalog, config.defaultApi), undefined, {
							id,
							enabled: true,
							...(requestedEfforts !== undefined ? { selectedEfforts: requestedEfforts } : {}),
							...(requestedDefaultEffort !== undefined ? { defaultEffort: requestedDefaultEffort } : {})
							}));
						}
						const activeCatalog = regionCatalogCache.get(`${region}|${regionBaseURL(config, region)}`)?.catalog
							?? (region === regionOf(config) ? catalog : null);
						const official = activeCatalog?.get(id);
						if (official?.maxTokensSource === "official" && typeof official.maxTokens === "number" && official.maxTokens > 0) {
							target = { ...target, maxTokens: official.maxTokens };
						}
						entries = existing !== undefined && existing.enabled !== false
						? active.map((entry) => entry.id === id ? target : entry)
						: [...active, target];
				} else {
					if (existing === undefined) {
						res.end(JSON.stringify({ ok: true, id, enabled: false, region }));
						return;
					}
					entries = active.filter((entry) => entry.id !== id);
				}
				const next = await updateOwnConfig(region === "cn"
					? { cnModels: entries, cnModelSource: "selected" }
					: { models: entries, modelSource: "selected" });
				notifyModelsUpdated(next);
				res.end(JSON.stringify({ ok: true, id, enabled: body.enabled, region }));
			} catch (error) {
				res.statusCode = 400;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: model toggle route");

	// Per-model availability check: probe every listed model on its own wire,
	// including models that are currently disabled in the model list.
	// The gateway listing says what should exist, but only an actual request
	// tells whether the provider still serves it. The empty-body validation
	// probe costs no tokens; retired models answer with an unavailable message,
	// and policy/region refusals are reported separately from retired models.
	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/models-check",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				assertMutationRequest(req);
				const config = resolved();
				const body = await readJsonBody(req).catch(() => ({}));
				const region = regionInputOf(body?.region, regionOf(config));
				let entry;
				if (region === regionOf(config)) {
					await refreshCatalog({ force: false });
					entry = { catalog, liveIds, mediaIds, plans, plansError, error: liveError, at: liveAt };
					regionCatalogCache.set(`${region}|${regionBaseURL(config, region)}`, entry);
				} else {
					entry = await loadRegionCatalog(config, region);
				}
				const key = await requireCredential(ctx, runtimeKeyRef(region, config.apiKeyEnv));
				const models = regionModels(config, region);
				const liveSet = new Set(entry.liveIds);
				const candidateIds = [];
				for (const item of models) {
					if ((liveSet.has(item.id) || entry.liveIds.length === 0) && !candidateIds.includes(item.id)) candidateIds.push(item.id);
				}
				for (const id of entry.liveIds) {
					if (!candidateIds.includes(id)) candidateIds.push(id);
				}
				const configuredById = new Map(models.map((item) => [item.id, item]));
				const started = Date.now();
				const checks = await mapLimit(candidateIds, 4, async (id) => {
					const stored = configuredById.get(id);
					try {
						const api = resolveEntry(id, stored, entry.catalog).api ?? stored?.api ?? config.defaultApi;
						if (typeof api !== "string" || api.length === 0) {
							return {
								ok: false,
								status: 0,
								api: "unknown",
								model: id,
								detail: "no wire protocol recorded for this model",
								availability: "unknown"
							};
						}
						return await probeCredential({
							baseURL: regionBaseURL(config, region),
							apiKey: key,
							api,
							model: id,
							timeoutMs: config.timeoutMs
						});
					} catch (error) {
						return {
							ok: false,
							status: 0,
							api: stored?.api ?? "unknown",
							model: id,
							detail: error instanceof Error ? error.message : String(error),
							availability: "unknown"
						};
					}
				});
				res.end(JSON.stringify({
					ok: true,
					region,
					ms: Date.now() - started,
					checked: checks.length,
					unavailable: checks.filter((check) => check.availability === "unavailable").map((check) => check.model),
					blocked: checks.filter((check) => check.availability === "blocked").map((check) => check.model),
					unknown: checks.filter((check) => check.availability === "unknown").map((check) => check.model),
					checks
				}));
			} catch (error) {
				res.statusCode = 502;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: model availability route");

	// Remember the display order produced by the latest availability check so the
	// next visit can show it before a fresh check finishes.
	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/model-order",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				assertMutationRequest(req);
				const config = resolved();
				const body = await readJsonBody(req);
				const region = regionInputOf(body?.region, regionOf(config));
				if (!Array.isArray(body?.order)) throw new Error("order must be an array of model ids");
				const order = await saveModelOrder(region, body.order);
				res.end(JSON.stringify({ ok: true, region, order }));
			} catch (error) {
				res.statusCode = 400;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: model order route");

	// ── configuration route ────────────────────────────────────────────────
	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/config",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				const config = resolved();
				const region = regionOf(config);
				if (req.method !== "POST") {
					const regions = {
						cn: await regionAccountStatus(config, "cn"),
						inter: await regionAccountStatus(config, "inter")
					};
					res.end(JSON.stringify({
						ok: true,
						providerRoute: config.providerRoute,
						region,
						baseURL: config.baseURL,
						cnBaseURL: config.cnBaseURL,
						interBaseURL: config.interBaseURL,
						apiKeyEnv: runtimeRefOf(config),
						keyConfigured: (await resolveCredential(ctx, runtimeRefOf(config))) !== undefined,
						defaultApi: config.defaultApi,
						showUsage: config.showUsage,
						cnShowUsage: config.cnShowUsage !== false,
						interShowUsage: config.interShowUsage !== false,
						cnEnabled: config.cnEnabled === true,
						interEnabled: config.interEnabled === true,
						connectionTest: connectionTestOf(config),
						cnConnectionTestState: config.cnConnectionTestState,
						cnConnectionTestError: config.cnConnectionTestError,
						cnConnectionTestBaseURL: config.cnConnectionTestBaseURL,
						connectionTestState: config.connectionTestState,
						connectionTestError: config.connectionTestError,
						connectionTestBaseURL: config.connectionTestBaseURL,
						accountConfigured: (await resolveCredential(ctx, controlRefOf(config))) !== undefined,
						accountEmail: accountEmailOf(config),
						workspaceId: workspaceIdOf(config),
						regions,
						modelSource: modelSourceOf(config),
						retries: config.retries,
						timeoutMs: config.timeoutMs,
						streamTimeoutMs: config.streamTimeoutMs,
						defaultContextWindow: config.defaultContextWindow,
						defaultMaxTokens: config.defaultMaxTokens,
						models: modelsOf(config)
					}));
					return;
				}
				assertMutationRequest(req);
				const body = await readJsonBody(req);
				/** @type {Record<string, unknown>} */
				const patch = {};
				const oldRegion = region;
				let targetRegion = oldRegion;
				let regionChanged = false;
				let enabledChanged = false;
				if (body.stationRegion !== undefined && body.stationRegion !== "cn" && body.stationRegion !== "inter") {
					throw new Error(`stationRegion must be one of ${REGION_IDS.join(", ")}`);
				}
				const stationRegion = body.stationRegion === "cn" || body.stationRegion === "inter" ? body.stationRegion : null;
				if (typeof body.region === "string") {
					if (!REGION_IDS.includes(/** @type {any} */ (body.region))) throw new Error(`region must be one of ${REGION_IDS.join(", ")}`);
					targetRegion = normalizeRegion(body.region);
					if (targetRegion !== oldRegion) {
						regionChanged = true;
						patch.region = targetRegion;
						patch[oldRegion === "cn" ? "cnBaseURL" : "interBaseURL"] = config.baseURL;
						const saved = targetRegion === "cn" ? config.cnBaseURL : config.interBaseURL;
						patch.baseURL = typeof saved === "string" && saved.length > 0 ? saved : defaultBaseURL(targetRegion);
					}
				}
				if (stationRegion !== null && typeof body.region !== "string") targetRegion = stationRegion;
				if (typeof body.baseURL === "string") {
					const next = body.baseURL.trim();
					if (!/^https?:\/\/[^/]/.test(next)) throw new Error("baseURL must start with http:// or https://");
					if (targetRegion === oldRegion || regionChanged) patch.baseURL = next;
					patch[targetRegion === "cn" ? "cnBaseURL" : "interBaseURL"] = next;
				}
				if (typeof body.defaultApi === "string") patch.defaultApi = body.defaultApi;
				if (stationRegion !== null && typeof body.showUsage === "boolean") {
					patch[stationRegion === "cn" ? "cnShowUsage" : "interShowUsage"] = body.showUsage;
				} else if (typeof body.showUsage === "boolean") {
					patch.showUsage = body.showUsage;
				}
				if (stationRegion !== null && typeof body.enabled === "boolean") {
					patch[stationRegion === "cn" ? "cnEnabled" : "interEnabled"] = body.enabled;
					enabledChanged = true;
				}
				if (typeof body.workspaceId === "string") {
					patch[targetRegion === "cn" ? "cnWorkspaceId" : "workspaceId"] = body.workspaceId.trim();
				}
				let next = Object.keys(patch).length > 0 ? await updateOwnConfig(patch) : config;
				if (typeof body.baseURL === "string") {
					const testedState = targetRegion === "cn" ? next.cnConnectionTestState : next.connectionTestState;
					const testedBaseURL = targetRegion === "cn" ? next.cnConnectionTestBaseURL : next.connectionTestBaseURL;
					const savedBaseURL = regionBaseURL(next, targetRegion);
					if (testedState !== "idle" && testedBaseURL !== savedBaseURL) {
						next = await updateOwnConfig(connectionTestPatch(targetRegion, "idle", "", ""));
					}
				}
				if (enabledChanged) {
					const cnOn = next.cnEnabled === true;
					const interOn = next.interEnabled === true;
					const preferred = cnOn && !interOn ? "cn" : interOn && !cnOn ? "inter" : null;
					if (preferred !== null && regionOf(next) !== preferred) {
						const oldActive = regionOf(next);
						const switchPatch = { region: preferred, baseURL: regionBaseURL(next, preferred) };
						switchPatch[oldActive === "cn" ? "cnBaseURL" : "interBaseURL"] = next.baseURL;
						next = await updateOwnConfig(switchPatch);
						regionChanged = true;
					}
				}
				if (typeof body.workspaceId === "string" || regionChanged || enabledChanged || typeof body.baseURL === "string") invalidateQuotaCache();
				invalidateSessionsMissingEffort(next);
				if (regionChanged || enabledChanged || typeof body.baseURL === "string") notifyModelsUpdated(next);
				if (regionChanged || typeof body.baseURL === "string") regionCatalogCache.clear();
				if (regionChanged) {
					catalog = new Map();
					plans = new Map();
					plansAt = 0;
					plansError = null;
					liveIds = [];
					mediaIds = [];
					liveAt = 0;
					liveError = null;
					catalogBase = null;
					void refreshCatalog({ force: true });
				}
				const regions = {
					cn: await regionAccountStatus(next, "cn"),
					inter: await regionAccountStatus(next, "inter")
				};
				res.end(JSON.stringify({
					ok: true,
					region: regionOf(next),
					baseURL: next.baseURL,
					cnBaseURL: next.cnBaseURL,
					interBaseURL: next.interBaseURL,
					apiKeyEnv: runtimeRefOf(next),
					keyConfigured: (await resolveCredential(ctx, runtimeRefOf(next))) !== undefined,
					defaultApi: next.defaultApi,
					showUsage: next.showUsage,
					cnShowUsage: next.cnShowUsage !== false,
					interShowUsage: next.interShowUsage !== false,
						cnEnabled: next.cnEnabled === true,
						interEnabled: next.interEnabled === true,
					connectionTest: connectionTestOf(next),
					cnConnectionTestState: next.cnConnectionTestState,
					cnConnectionTestError: next.cnConnectionTestError,
					cnConnectionTestBaseURL: next.cnConnectionTestBaseURL,
					connectionTestState: next.connectionTestState,
					connectionTestError: next.connectionTestError,
					connectionTestBaseURL: next.connectionTestBaseURL,
					accountConfigured: (await resolveCredential(ctx, controlRefOf(next))) !== undefined,
					accountEmail: accountEmailOf(next),
					workspaceId: workspaceIdOf(next),
					regions,
					modelSource: modelSourceOf(next)
				}));
			} catch (error) {
				res.statusCode = 400;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: config route");

	// ── usage route ────────────────────────────────────────────────────────
	// Subscription rolling credit windows and API wallet balances read from the
	// control plane with the control key stored by account sign-in.
	/** @type {Map<string, { at: number, value: any }>} */
	const quotaCache = new Map();
	/** @type {Map<string, Promise<any>>} */
	const quotaInflight = new Map();
	let quotaEpoch = 0;
	const invalidateQuotaCache = () => {
		quotaEpoch += 1;
		quotaCache.clear();
		quotaInflight.clear();
	};
	const QUOTA_CACHE_MS = 60000;
	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/usage",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				const config = resolved();
				const url = new URL(String(req.url ?? "/"), "http://127.0.0.1");
				const requestedRegion = url.searchParams.get("region");
				const parsedRegion = parseRegion(requestedRegion);
				if (requestedRegion !== null && parsedRegion === null) {
					res.statusCode = 400;
					res.end(JSON.stringify({ ok: false, error: `region must be one of ${REGION_IDS.join(", ")}` }));
					return;
				}
				const region = parsedRegion ?? regionOf(config);
				const force = url.searchParams.get("force") === "1";
				const locale = uiLocale(ctx);
				const workspaceId = workspaceIdFor(config, region);
				const controlKey = await resolveCredential(ctx, controlKeyRef(region));
				const signedIn = controlKey !== undefined;
				const enabled = regionEnabled(config, region);
				const cacheKey = `${region}:${workspaceId}`;
				const cached = quotaCache.get(cacheKey);
				if (!force && cached !== undefined && Date.now() - cached.at < QUOTA_CACHE_MS) {
					rememberRegionTier(region, cached.value);
					res.end(JSON.stringify({ ok: true, source: "account", region, signedIn, enabled, showUsage: regionShowUsage(config, region), quota: cached.value }));
					return;
				}
				let pending = quotaInflight.get(cacheKey);
				if (pending === undefined) {
					const epoch = quotaEpoch;
					pending = (async () => {
						const quota = controlKey === undefined
							? { ok: false, source: "account", windows: [], error: "not signed in to an OpenDesign account — use the OpenDesign account sign-in on this card" }
							: await readAccountQuota({ controlKey, workspaceId, locale, region });
						// a successful read is cached; a failure is not, so the next open retries
						if (quota.ok === true && epoch === quotaEpoch) quotaCache.set(cacheKey, { at: Date.now(), value: quota });
						return quota;
					})();
					quotaInflight.set(cacheKey, pending);
					const cleanup = () => {
						if (quotaInflight.get(cacheKey) === pending) quotaInflight.delete(cacheKey);
					};
					pending.then(cleanup, cleanup);
				}
				const quota = await pending;
				rememberRegionTier(region, quota);
				res.end(JSON.stringify({ ok: true, source: "account", region, signedIn, enabled, showUsage: regionShowUsage(config, region), quota }));
			} catch (error) {
				res.statusCode = 500;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: usage route");

	// ── reset cards ───────────────────────────────────────────────────────
	// List the account's spendable reset cards and spend the one expiring
	// first. A spend is irreversible, so it is guarded: one pending operation
	// id is persisted before the request; a lost answer is settled by reading
	// that operation and re-asking the SAME id/card when (and only when) the
	// control plane says it never heard of it. A retry never picks a new card.
	let resetCardBusy = false;
	/** @param {any} body */
	const clearedWindowNames = (body) => Array.isArray(body?.windows)
		? body.windows.map((w) => /** @type {any} */ (w)?.name || windowLabel(/** @type {any} */ (w)?.durationSeconds))
		: [];

	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/reset-cards",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				const config = resolved();
				const url = new URL(String(req.url ?? "/"), "http://127.0.0.1");
				const requestedRegion = url.searchParams.get("region");
				const parsedRegion = parseRegion(requestedRegion);
				if (requestedRegion !== null && parsedRegion === null) {
					res.statusCode = 400;
					res.end(JSON.stringify({ ok: false, cards: [], count: 0, firstExpiring: null, error: `region must be one of ${REGION_IDS.join(", ")}` }));
					return;
				}
				const region = parsedRegion ?? regionOf(config);
				const controlKey = await resolveCredential(ctx, controlKeyRef(region));
				const result = controlKey === undefined
					? { ok: false, cards: [], count: 0, firstExpiring: null, error: "not signed in to an OpenDesign account — use the OpenDesign account sign-in on this card" }
					: await fetchResetCards(controlKey, { region });
				res.end(JSON.stringify({ ...result, region, signedIn: controlKey !== undefined }));
			} catch (error) {
				res.statusCode = 500;
				res.end(JSON.stringify({ ok: false, cards: [], count: 0, firstExpiring: null, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: reset-cards list route");

	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/reset-cards/use",
		handler: async (req, res) => {
			jsonResponse(res);
			if (resetCardBusy) {
				res.statusCode = 409;
				res.end(JSON.stringify({ ok: false, error: "another reset-card operation is already in progress" }));
				return;
			}
			resetCardBusy = true;
			try {
				assertMutationRequest(req);
				const body = await readJsonBody(req).catch(() => ({}));
				const wantedCardId = typeof body?.cardId === "string" && body.cardId.length > 0 ? body.cardId : "";
				const config = resolved();
				const region = regionInputOf(body?.region, regionOf(config));
				const controlKey = await resolveCredential(ctx, controlKeyRef(region));
				if (controlKey === undefined) throw new Error("not signed in to an OpenDesign account — use the OpenDesign account sign-in on this card");
				let workspaceId = workspaceIdFor(config, region);
				if (workspaceId.length === 0) workspaceId = (await fetchCurrentWorkspace({ controlKey, region })).id;
				const pending = await readPendingReset();
				/** @type {Awaited<ReturnType<typeof postResetCard>>|undefined} */
				let posted;
				/** @type {{ cardId: string, workspaceId: string, operationId: string, startedAt?: number, region: "inter"|"cn" }} */
				let spend;
				if (pending !== null) {
					if (wantedCardId.length > 0 && pending.cardId !== wantedCardId) {
						throw new Error("another reset-card operation is pending for a different card; settle that card first");
					}
					if (pending.region !== region) throw new Error("a pending reset belongs to another region; finish or clear it before switching regions");
					if (pending.workspaceId !== workspaceId) throw new Error("a pending reset belongs to another workspace; finish or clear it before switching workspaces");
					const op = await readResetOperation(controlKey, pending, { region });
					if (op.kind === "landed") {
						await clearPendingReset();
						invalidateQuotaCache();
						res.end(JSON.stringify({ ok: true, settled: true, used: true, cardId: pending.cardId, cleared: clearedWindowNames(op.body) }));
						return;
					}
					if (op.kind === "failed") {
						await clearPendingReset();
						res.end(JSON.stringify({ ok: false, error: `the reset ${op.state ?? "failed"}: nothing was cleared, and that card is gone` }));
						return;
					}
					if (op.kind === "unknown") {
						res.end(JSON.stringify({ ok: false, unknown: true, error: "the previous reset's outcome is not confirmed — its card may already be spent. Click again to check that same operation (no new card is spent)." }));
						return;
					}
					// no-record: only now is it safe to re-ask the SAME operation, card and workspace
					spend = pending;
					posted = await postResetCard(controlKey, pending, { region });
				} else {
					const cards = await fetchResetCards(controlKey, { region });
					if (cards.ok !== true) throw new Error(cards.error ?? "could not read the reset cards");
					if (cards.count === 0) {
						res.end(JSON.stringify({ ok: false, error: "there are no reset cards available" }));
						return;
					}
					const chosen = wantedCardId.length > 0
						? cards.cards.find((card) => card.id === wantedCardId)
						: cards.firstExpiring;
					if (chosen === undefined) {
						res.end(JSON.stringify({ ok: false, error: "that reset card is no longer available; refresh the list and try again" }));
						return;
					}
					spend = { cardId: chosen.id, workspaceId, operationId: newOperationId(), startedAt: Date.now(), region };
					await savePendingReset(spend);
					posted = await postResetCard(controlKey, spend, { region });
				}
				if (posted.ok) {
					const outcome = operationOutcome(posted.body, spend);
					if (outcome === "landed") {
						await clearPendingReset();
						invalidateQuotaCache();
						const cleared = clearedWindowNames(posted.body);
						res.end(JSON.stringify({ ok: true, used: true, cardId: spend.cardId, cleared }));
						return;
					}
					if (outcome === "failed") {
						await clearPendingReset();
						res.end(JSON.stringify({ ok: false, error: `the reset ${posted.body?.state ?? "failed"}: nothing was cleared, and that card is gone` }));
						return;
					}
					// 2xx but not a confirmed outcome: keep the pending record for a later settle
					res.end(JSON.stringify({ ok: false, unknown: true, error: "the reset answer did not confirm the spend — click again to check the same operation, not a new card" }));
					return;
				}
				if (FINAL_STATUSES.includes(posted.status)) {
					await clearPendingReset();
					const why = posted.body?.error?.message ?? posted.body?.message ?? posted.error ?? `HTTP ${posted.status}`;
					res.end(JSON.stringify({ ok: false, error: `the reset was refused: ${String(why).slice(0, 160)}` }));
					return;
				}
				// transport failure or non-final HTTP status: keep pending, say the result is unknown
				res.end(JSON.stringify({ ok: false, unknown: true, error: "the reset was not confirmed — the card may already be spent. Clicking again checks that same operation, not a new card." }));
			} catch (error) {
				const code = error !== null && typeof error === "object" ? /** @type {any} */ (error).code : undefined;
				const message = code === "EEXIST"
					? "another reset-card operation is already pending; retry to settle it"
					: error instanceof Error ? error.message : String(error);
				res.statusCode = 400;
				res.end(JSON.stringify({ ok: false, error: message }));
			} finally {
				resetCardBusy = false;
			}
		}
	}), "dsh-opendesign-connect: reset-cards use route");

	// ── account sign-in (device authorization) ────────────────────────────
	// Account device authorization: POST /api/v1/cli/device-authorizations,
	// the user approves the activation page, then the token endpoint returns the
	// account's control key and runtime key. The host owns polling and stores both
	// keys in DSH credentials; neither key is returned to the browser.
	/** @type {{ state: string, region: "inter"|"cn", deviceId: string, deviceSecret: string, userCode: string, url: string, interval: number, expiresAt: number, error: string|null, account: { email: string, uid: string }|null, workspaceId: string|null } } */
	let login = { state: "idle", region: regionOf(resolved()), deviceId: "", deviceSecret: "", userCode: "", url: "", interval: 2, expiresAt: 0, error: null, account: null, workspaceId: null };
	/** @type {ReturnType<typeof setTimeout>|undefined} */
	let loginTimer;
	let loginGeneration = 0;
	const stopLoginTimer = () => {
		if (loginTimer !== undefined) {
			clearTimeout(loginTimer);
			loginTimer = undefined;
		}
	};
	const cancelLogin = () => {
		loginGeneration += 1;
		stopLoginTimer();
		if (login.state === "pending") login = { ...login, state: "idle", error: null };
	};
	function resetLoginState() {
		loginGeneration += 1;
		stopLoginTimer();
		login = {
			state: "idle", region: regionOf(resolved()), deviceId: "", deviceSecret: "", userCode: "", url: "",
			interval: 2, expiresAt: 0, error: null, account: null, workspaceId: null
		};
	}
	const clearCredentialRef = async (refName) => {
		if (typeof refName !== "string" || refName.length === 0) return;
		const credentials = ctx.get("credentials");
		if (credentials === undefined) return;
		const ref = credentialRef(refName);
		if (typeof credentials.unset === "function") await credentials.unset(ref);
		else if (typeof credentials.remove === "function") await credentials.remove(ref);
		else if (typeof credentials.set === "function") await credentials.set(ref, "");
	};
	/** Remove this plugin's own override rows from the profile patch, keeping other plugins' rows and comments. */
	const clearPluginConfig = () => {
		try {
			const profile = ctx.get("profileContext");
			const patchPath = typeof profile?.patchPath === "string"
				? profile.patchPath
				: process.env.DSH_PROFILE_DIR ? join(process.env.DSH_PROFILE_DIR, "cordis.patch.yml") : "";
			if (patchPath.length === 0) return false;
			const text = stripPluginPatchRows(readFileSync(patchPath, "utf8"));
			if (text === null) return false;
			writeFileSync(patchPath, text, "utf8");
			return true;
		} catch {
			return false;
		}
	};
	let userDataCleanupStarted = false;
	const cleanupLocalUserData = async () => {
		if (userDataCleanupStarted) return;
		userDataCleanupStarted = true;
		clearPluginConfig();
		try { resetLoginState(); } catch {}
		let config = {};
		try { config = resolved(); } catch {}
		const refs = new Set([
			controlKeyRef("cn"), controlKeyRef("inter"),
			runtimeKeyRef("cn"), runtimeKeyRef("inter"),
			"OPENDESIGN_GO_CONTROL_KEY", "OPENDESIGN_GO_CN_CONTROL_KEY",
			"OPENDESIGN_GO_RUNTIME_KEY", "OPENDESIGN_GO_CN_RUNTIME_KEY",
			typeof config.apiKeyEnv === "string" ? config.apiKeyEnv : ""
		]);
		await Promise.all([...refs].filter((ref) => ref.length > 0).map((ref) => clearCredentialRef(ref).catch(() => undefined)));
		try { await clearPendingReset(); } catch {}
		try { await clearModelOrder(); } catch {}
		invalidateQuotaCache();
		regionCatalogCache.clear();
		regionTiers.clear();
		regionBilling.clear();
		catalog = new Map();
		liveIds = [];
		mediaIds = [];
		plans = new Map();
		liveAt = 0;
		plansAt = 0;
		liveError = null;
		plansError = null;
		try { notifyModelsUpdated(resolved()); } catch {}
	};
	if (typeof ctx.on === "function") {
		try {
			const listenerDispose = ctx.on("plugin-manager/operation", (operation) => {
				if (operation === null || typeof operation !== "object" || operation.phase !== "started" || operation.reason !== "remove") return;
				const target = typeof operation.target === "string" ? operation.target : "";
				if (target === "dsh-opendesign-connect" || target.startsWith("dsh-opendesign-connect@")) void cleanupLocalUserData();
			});
			if (typeof listenerDispose === "function") ctx.effect(() => listenerDispose, "dsh-opendesign-connect: uninstall cleanup listener");
		} catch {}
	}
	// Clear the pending timer and uninstall local user data if the profile package was removed.
	ctx.effect(() => () => {
		loginGeneration += 1;
		stopLoginTimer();
		if (userDataCleanupStarted) return;
		void (async () => {
			try {
				const profileDir = process.env.DSH_PROFILE_DIR;
				if (!profileDir) return;
				const { readFile } = await import("node:fs/promises");
				const { join } = await import("node:path");
				const pkg = JSON.parse(await readFile(join(profileDir, "package.json"), "utf8"));
				const deps = pkg !== null && typeof pkg === "object" && pkg.dependencies !== null && typeof pkg.dependencies === "object" ? pkg.dependencies : {};
				if (!Object.prototype.hasOwnProperty.call(deps, "dsh-opendesign-connect")) await cleanupLocalUserData();
			} catch {}
		})();
	}, "dsh-opendesign-connect: sign-in timer cleanup");

	/** Everything the card may see about the sign-in: never a key or deviceSecret. */
	const loginSnapshot = () => ({
		state: login.state,
		region: login.region,
		...(login.state === "pending" || login.state === "expired" || login.state === "error" || login.state === "denied"
			? {
				userCode: login.userCode,
				url: buildActivationUrl({ region: login.region, activationUrl: login.url, deviceId: login.deviceId, userCode: login.userCode }),
				expiresAt: login.expiresAt
			}
			: {}),
		error: login.error,
		account: login.account,
		workspaceId: login.workspaceId
	});

	/**
	 * One poll tick of a pending sign-in. Approved → persist credentials and
	 * switch the quota source; expired/denied/error → terminal; network hiccup
	 * or pending → schedule the next tick.
	 */
	async function pollLogin(generation) {
		if (generation !== loginGeneration || login.state !== "pending") return;
		const region = normalizeRegion(login.region);
		if (Date.now() > login.expiresAt) {
			login = { ...login, state: "expired", error: "the code ran out before it was approved — start again" };
			return;
		}
		/** @type {Awaited<ReturnType<typeof pollDeviceAuthorization>>|null} */
		let result = null;
		try {
			result = await pollDeviceAuthorization({ deviceId: login.deviceId, deviceSecret: login.deviceSecret }, { region });
		} catch {
			result = null; // a hiccup on the way to the approval is not the sign-in failing
		}
		if (generation !== loginGeneration) return;
		if (result !== null && result.state === "approved") {
			try {
				const credentials = ctx.get("credentials");
				if (credentials === undefined) throw new Error("the credentials service is not mounted, so the sign-in cannot be stored");
				const config = resolved();
				if (generation !== loginGeneration || login.state !== "pending") return;
				await Promise.all([
					credentials.set(credentialRef(controlKeyRef(region)), result.controlKey),
					// the runtime key is the inference credential; the sign-in is the only way it is written
					credentials.set(credentialRef(runtimeKeyRef(region, config.apiKeyEnv)), result.runtimeKey)
				]);
				if (generation !== loginGeneration || login.state !== "pending") return;
				let workspaceId = "";
				try {
					workspaceId = (await fetchCurrentWorkspace({ controlKey: result.controlKey, region })).id;
				} catch {
					workspaceId = ""; // the account reader discovers it on the first usage read
				}
				if (generation !== loginGeneration || login.state !== "pending") return;
				await updateOwnConfig(accountPatch(region, result.email, workspaceId));
				if (generation !== loginGeneration || login.state !== "pending") return;
				login = {
					...login,
					state: "approved",
					region,
					error: null,
					account: { email: result.email, uid: result.uid },
					workspaceId: workspaceId.length > 0 ? workspaceId : null
				};
				regionCatalogCache.delete(`${region}|${regionBaseURL(resolved(), region)}`);
				regionTiers.delete(region);
				notifyModelsUpdated(resolved());
			} catch (error) {
				if (generation === loginGeneration) {
					login = { ...login, state: "error", error: error instanceof Error ? error.message : String(error) };
				}
			}
			return;
		}
		if (result !== null && (result.state === "expired" || result.state === "denied" || result.state === "error")) {
			login = { ...login, state: result.state, error: result.error };
			return;
		}
		loginTimer = setTimeout(() => {
			void pollLogin(generation);
		}, Math.max(1, login.interval) * 1000);
		loginTimer.unref?.();
	}

	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/login/start",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				assertMutationRequest(req);
				cancelLogin();
				const generation = loginGeneration;
				const body = await readJsonBody(req).catch(() => ({}));
				const region = regionInputOf(body?.region, regionOf(resolved()));
				const device = await startDeviceAuthorization({ region });
				login = {
					state: "pending",
					region,
					deviceId: device.deviceId,
					deviceSecret: device.deviceSecret,
					userCode: device.userCode,
					url: device.activationUrl,
					interval: device.interval,
					expiresAt: device.expiresAt,
					error: null,
					account: null,
					workspaceId: null
				};
				loginTimer = setTimeout(() => {
					void pollLogin(generation);
				}, Math.max(1, device.interval) * 1000);
				loginTimer.unref?.();
				res.end(JSON.stringify({ ok: true, ...loginSnapshot() }));
			} catch (error) {
				res.statusCode = 502;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: sign-in start route");

	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/login/status",
		handler: async (req, res) => {
			jsonResponse(res);
			const config = resolved();
			const activeRegion = regionOf(config);
			const url = new URL(String(req.url ?? "/"), "http://127.0.0.1");
			const requestedRegion = url.searchParams.get("region");
			const parsedRegion = parseRegion(requestedRegion);
			if (requestedRegion !== null && parsedRegion === null) {
				res.statusCode = 400;
				res.end(JSON.stringify({ ok: false, error: `region must be one of ${REGION_IDS.join(", ")}` }));
				return;
			}
			const explicit = parsedRegion !== null;
			const region = parsedRegion ?? activeRegion;
			const snapshot = login.region === region || (!explicit && login.state === "pending")
				? loginSnapshot()
				: { state: "idle", region, error: null, account: null, workspaceId: null };
			const controlKey = await resolveCredential(ctx, controlKeyRef(region));
			res.end(JSON.stringify({
				ok: true,
				...snapshot,
				controlKeyRef: controlKeyRef(region),
				accountConfigured: controlKey !== undefined,
				accountEmail: region === "cn" ? config.cnAccountEmail : config.accountEmail
			}));
		}
	}), "dsh-opendesign-connect: sign-in status route");

	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/login/cancel",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				assertMutationRequest(req);
				cancelLogin();
				res.end(JSON.stringify({ ok: true, ...loginSnapshot() }));
			} catch (error) {
				res.statusCode = 400;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: sign-in cancel route");

	ctx.effect(() => ctx.webServer.register({
		kind: "exact",
		path: "/dsh-opendesign-connect/logout",
		handler: async (req, res) => {
			jsonResponse(res);
			try {
				assertMutationRequest(req);
				const body = await readJsonBody(req).catch(() => ({}));
				const config = resolved();
				const activeRegion = regionOf(config);
				const region = regionInputOf(body?.region, activeRegion);
				if (login.region === region) resetLoginState();
				await Promise.all([clearCredentialRef(controlKeyRef(region)), clearCredentialRef(runtimeKeyRef(region, config.apiKeyEnv))]);
				await updateOwnConfig(accountPatch(region, "", ""));
				invalidateQuotaCache();
				regionCatalogCache.delete(`${region}|${regionBaseURL(resolved(), region)}`);
				regionTiers.delete(region);
				notifyModelsUpdated(resolved());
				if (region === activeRegion) {
					liveIds = [];
					mediaIds = [];
					liveAt = 0;
					liveError = null;
					catalogBase = null;
				}
				res.end(JSON.stringify({
					ok: true,
					region,
					...(login.region === region
						? loginSnapshot()
						: { state: "idle", region, error: null, account: null, workspaceId: null }),
					controlKeyRef: controlKeyRef(region),
					accountConfigured: false,
					accountEmail: ""
				}));
			} catch (error) {
				res.statusCode = 400;
				res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
			}
		}
	}), "dsh-opendesign-connect: sign-out route");

	// ── chat commands ──────────────────────────────────────────────────────
	if (typeof ctx.commands?.register === "function") {
			ctx.commands.register({
				name: "opendesign-connect-refresh",
				description: "refresh metadata for enabled OpenDesign Connect models (model picker updates immediately)",
					handler: async () => {
						try {
							await refreshCatalog({ force: true });
							if (liveError !== null) throw new Error(liveError);
							const currentConfig = resolved();
							const existing = modelsOf(currentConfig);
							const active = enabledModelEntries(existing);
							const activeIds = new Set(active.map((model) => model.id));
							const syncedIds = orderedLiveIds(active).filter((id) => activeIds.has(id));
							const models = buildModelEntries(syncedIds, active).map(modelEntryForStorage);
							const region = regionOf(currentConfig);
						const next = await updateOwnConfig(region === "cn"
							? { cnModels: models, cnModelSource: "selected" }
							: { models, modelSource: "selected" });
						regionCatalogCache.set(`${region}|${regionBaseURL(next, region)}`, { catalog, liveIds, mediaIds, plans, plansError, error: liveError, at: liveAt });
						notifyModelsUpdated(next);
						const removed = [...activeIds].filter((id) => !liveIds.includes(id)).length;
						const zh = uiLocale(ctx) === "zh";
						return {
							kind: "success",
							text: zh
								? `OpenDesign Connect 已启用模型已同步：共 ${models.length} 个${removed > 0 ? `，移除 ${removed} 个已下线模型` : ""}。`
								: `OpenDesign Connect enabled models synced: ${models.length} total${removed > 0 ? `, ${removed} removed` : ""}.`
						};
				} catch (error) {
					return { kind: "error", text: error instanceof Error ? error.message : String(error) };
				}
			}
		});

		ctx.commands.register({
			name: "opendesign-connect-usage",
			description: "show OpenDesign Connect subscription quota windows and remaining reset cards",
			handler: async () => {
				try {
					const config = resolved();
					const region = regionOf(config);
					const controlKey = await resolveCredential(ctx, controlRefOf(config));
					if (controlKey === undefined) {
						throw new Error("not signed in to an OpenDesign account — sign in from Settings → Plugins → OpenDesign Connect");
					}
					const zh = uiLocale(ctx) === "zh";
					const locale = zh ? "zh" : "en";
					const [quota, cards] = await Promise.all([
						readAccountQuota({ controlKey, workspaceId: workspaceIdOf(config), locale, region }),
						fetchResetCards(controlKey, { region }).catch(() => null)
					]);
					if (quota.ok !== true) throw new Error(quota.error ?? "quota request failed");
					const lines = [zh ? "OpenDesign Connect 订阅用量:" : "OpenDesign Connect plan usage:"];
					for (const window of quota.windows) {
						const usedPct = Math.round(Number(window.usedPercent ?? (100 - (Number(window.percent) || 0))) || 0);
						const reset = typeof window.resetAt === "number" && window.resetAt > 0
							? (zh
								? `, ${new Date(window.resetAt).toLocaleString("zh-CN")} 重置`
								: `, resets ${new Date(window.resetAt).toLocaleString("en-US")}`)
							: "";
						lines.push(zh
							? `  ${window.label || window.id}: 已用 ${usedPct}% (${window.remaining}/${window.limit} 剩余)${reset}`
							: `  ${window.label || window.id}: ${usedPct}% used (${window.remaining}/${window.limit} left)${reset}`);
					}
					if (cards && cards.ok === true) {
						lines.push(zh ? `  重置卡: ${cards.count} 张` : `  Reset cards: ${cards.count}`);
					}
					return { kind: "success", text: lines.join("\n") };
				} catch (error) {
					return { kind: "error", text: error instanceof Error ? error.message : String(error) };
				}
			}
		});
	}

	// ── self-host the browser bundle ───────────────────────────────────────
	mountClientBundle(ctx, {
		id: "dsh-opendesign-connect",
		routePath: "/dsh-opendesign-connect/client.js",
		bundleUrl: new URL("./client.js", import.meta.url)
	});
}
