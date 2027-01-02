import assert from "node:assert/strict";
import test from "node:test";

import { catalogEntryFields, composeModelEntry, enabledModelEntries, fetchPlans, mergeCatalog, mergeModelStorage, modelEnabledByDefault, modelEntryForStorage, resolveEntry, selectionNeedsReselect, servedEntries, squashId } from "../lib/catalog.js";
import { buildActivationUrl } from "../lib/auth.js";
import { Config, DEFAULTS } from "../lib/config-schema.js";
import { plainModelName, rawEffortName } from "../lib/display.js";
import { buildModelInfo } from "../lib/model-info.js";
import { classifyProbeAvailability } from "../lib/probe.js";
import { normalizeRegion, parseRegion } from "../lib/regions.js";
import { fetchResetCards } from "../lib/reset-cards.js";
import { readAccountQuota, windowLabel } from "../lib/usage.js";

const MODEL_ID = "deepseek-v4.1-flash";

function sampleCatalog() {
	const liveRows = [{
		id: MODEL_ID,
		context_length: 1_000_000,
		max_completion_tokens: 32_000,
		architecture: { input_modalities: ["text", "image"], output_modalities: ["text"] },
		supports_reasoning: true,
		metadata: { reasoning_effort: "high", supported_reasoning_efforts: ["minimal", "low", "medium", "high", "max"] }
	}];
	const plans = new Map([[squashId(MODEL_ID), { id: MODEL_ID, name: "DeepSeek V4.1 Flash", kind: "text" }]]);
	return mergeCatalog(liveRows, plans);
}

const DEFAULT_CONFIG = {
	providerRoute: "opendesign-go",
	defaultContextWindow: 1_048_576
};

test("plainModelName returns the configured or catalog name without capability tags", () => {
	assert.equal(plainModelName(undefined, { name: "DeepSeek V4.1 Flash" }), "DeepSeek V4.1 Flash");
	assert.equal(plainModelName({ name: "Custom Name" }, { name: "Catalog Name" }), "Custom Name");
	assert.equal(plainModelName(undefined, {}), undefined);
});

test("rawEffortName returns the exact effort id in every case", () => {
	for (const effort of ["off", "minimal", "low", "medium", "high", "xhigh", "max", "custom-level"]) {
		assert.equal(rawEffortName(effort), effort);
	}
});

test("resolveEntry keeps model names plain while preserving capability metadata", () => {
	const { catalog } = sampleCatalog();
	const resolved = resolveEntry(MODEL_ID, undefined, catalog);
	assert.equal(resolved.name, "DeepSeek V4.1 Flash");
	assert.doesNotMatch(resolved.name, /推理|图文|Reasoning|Image/);
	assert.equal(resolved.reasoning, true);
	assert.deepEqual(resolved.input, ["text", "image"]);
	assert.deepEqual(resolved.efforts, ["minimal", "low", "medium", "high", "max"]);
	assert.equal(resolved.defaultEffort, "max");
});

test("resolveEntry honors configured overrides and treats empty input as undeclared", () => {
	const { catalog } = sampleCatalog();
	const resolved = resolveEntry(MODEL_ID, {
		id: MODEL_ID,
		name: "My DeepSeek",
		contextWindow: 1234,
		maxTokens: 5678,
		input: [],
		efforts: ["low", "high", "turbo"],
		api: "anthropic-messages"
	}, catalog);
	assert.equal(resolved.name, "My DeepSeek");
	assert.equal(resolved.contextWindow, 1234);
	assert.equal(resolved.maxTokens, 5678);
	assert.deepEqual(resolved.input, ["text", "image"]);
	assert.deepEqual(resolved.availableEfforts, ["minimal", "low", "medium", "high", "max", "turbo"]);
	assert.deepEqual(resolved.efforts, ["minimal", "low", "medium", "high", "max", "turbo"]);
	assert.equal(resolved.api, "anthropic-messages");
});

test("stored defaultEffort overrides the highest selected level while it remains selected", () => {
	const { catalog } = sampleCatalog();
	const resolved = resolveEntry(MODEL_ID, { id: MODEL_ID, selectedEfforts: ["low", "max"], defaultEffort: "low" }, catalog);
	assert.equal(resolved.defaultEffort, "low");
	const info = buildModelInfo({ provider: "opendesign-go", id: MODEL_ID, resolved, config: DEFAULT_CONFIG });
	assert.equal(info.reasoning.defaultEffort, "low");
	const invalid = resolveEntry(MODEL_ID, { id: MODEL_ID, selectedEfforts: ["max"], defaultEffort: "low" }, catalog);
	assert.equal(invalid.defaultEffort, "max");
});

test("buildModelInfo exposes plain names and raw English reasoning effort labels", () => {
	const { catalog } = sampleCatalog();
	const resolved = resolveEntry(MODEL_ID, undefined, catalog);
	const info = buildModelInfo({ provider: "opendesign-go", id: MODEL_ID, resolved, config: DEFAULT_CONFIG });
	assert.equal(info.provider, "opendesign-go");
	assert.equal(info.id, MODEL_ID);
	assert.equal(info.name, "DeepSeek V4.1 Flash");
	assert.doesNotMatch(info.name, /推理|图文/);
	assert.deepEqual(info.inputModalities, ["text", "image"]);
	assert.deepEqual(info.reasoning.efforts, [
		{ id: "off", name: "off" },
		{ id: "minimal", name: "minimal" },
		{ id: "low", name: "low" },
		{ id: "medium", name: "medium" },
		{ id: "high", name: "high" },
		{ id: "max", name: "max" }
	]);
	for (const effort of info.reasoning.efforts) {
		assert.equal(effort.name, effort.id);
		assert.doesNotMatch(effort.name, /[关闭最小低中高最大超高]/);
	}
	assert.equal(info.reasoning.defaultEffort, "max");
	assert.equal(info.context.contextWindow, 1_000_000);

	const explicitDefault = resolveEntry(MODEL_ID, { id: MODEL_ID, defaultEffort: "low" }, catalog);
	const explicitInfo = buildModelInfo({ provider: "opendesign-go", id: MODEL_ID, resolved: explicitDefault, config: DEFAULT_CONFIG });
	assert.equal(explicitInfo.reasoning.defaultEffort, "low");
});

test("buildModelInfo keeps custom effort ids verbatim and omits reasoning for non-reasoning models", () => {
	const reasoning = buildModelInfo({
		provider: "opendesign-go",
		id: "custom-model",
		resolved: { name: "Custom Model", reasoning: true, efforts: ["turbo", "ultra"], input: ["text"] },
		config: DEFAULT_CONFIG
	});
	assert.deepEqual(reasoning.reasoning.efforts.map((effort) => effort.name), ["off", "turbo", "ultra"]);
	assert.equal(reasoning.reasoning.defaultEffort, undefined);

	const plain = buildModelInfo({
		provider: "opendesign-go",
		id: "plain-model",
		resolved: { name: "Plain Model", reasoning: false, efforts: ["high"] },
		config: DEFAULT_CONFIG
	});
	assert.equal(plain.reasoning, undefined);
	assert.equal(plain.name, "Plain Model");
});

test("stored catalog entries keep locale-neutral plain names", () => {
	const { catalog } = sampleCatalog();
	const fields = resolveEntry(MODEL_ID, undefined, catalog);
	assert.equal(fields.name, "DeepSeek V4.1 Flash");
	assert.equal(fields.kind, "text");
	assert.equal(fields.offWire, "none");
});

test("selectedEfforts limits picker reasoning levels and defaults to all official efforts", () => {
	const { catalog } = sampleCatalog();
	const defaults = resolveEntry(MODEL_ID, undefined, catalog);
	assert.deepEqual(defaults.selectedEfforts, ["minimal", "low", "medium", "high", "max"]);
	assert.deepEqual(defaults.efforts, defaults.availableEfforts);

	const subsetResolved = resolveEntry(MODEL_ID, { id: MODEL_ID, selectedEfforts: ["low", "max"] }, catalog);
	assert.deepEqual(subsetResolved.selectedEfforts, ["low", "max"]);
	assert.deepEqual(subsetResolved.efforts, ["low", "max"]);
	assert.deepEqual(subsetResolved.availableEfforts, ["minimal", "low", "medium", "high", "max"]);
	const subsetInfo = buildModelInfo({ provider: "opendesign-go", id: MODEL_ID, resolved: subsetResolved, config: DEFAULT_CONFIG });
	assert.deepEqual(subsetInfo.reasoning.efforts.map((effort) => effort.name), ["off", "low", "max"]);

	const noneResolved = resolveEntry(MODEL_ID, { id: MODEL_ID, selectedEfforts: [] }, catalog);
	assert.deepEqual(noneResolved.efforts, []);
	const noneInfo = buildModelInfo({ provider: "opendesign-go", id: MODEL_ID, resolved: noneResolved, config: DEFAULT_CONFIG });
	assert.deepEqual(noneInfo.reasoning.efforts.map((effort) => effort.name), ["off"]);
});

test("gateway-provided reasoning efforts are read from official metadata", () => {
	const { catalog } = mergeCatalog([{
		id: "gateway-model",
		context_length: 100_000,
		architecture: { input_modalities: ["text"], output_modalities: ["text"] },
		supports_reasoning: true,
		metadata: { reasoning_effort: "medium", supported_reasoning_efforts: ["low", "medium", "high"] }
	}], new Map());
	const resolved = resolveEntry("gateway-model", undefined, catalog);
	assert.deepEqual(resolved.availableEfforts, ["low", "medium", "high"]);
	assert.deepEqual(resolved.selectedEfforts, ["low", "medium", "high"]);
});

test("model entries persist and clear an explicit default reasoning effort", () => {
	const { catalog } = sampleCatalog();
	const base = composeModelEntry(catalogEntryFields(MODEL_ID, catalog), undefined, "m");
	assert.equal(base.defaultEffort, undefined);
	const chosen = composeModelEntry(catalogEntryFields(MODEL_ID, catalog), base, {
		selectedEfforts: ["low", "high"],
		defaultEffort: "low"
	});
	assert.equal(chosen.defaultEffort, "low");
	const cleared = composeModelEntry(catalogEntryFields(MODEL_ID, catalog), chosen, { defaultEffort: null });
	assert.equal(cleared.defaultEffort, undefined);
	const config = Config({ models: [{ id: MODEL_ID, selectedEfforts: ["low", "high"], defaultEffort: "low" }] });
	assert.equal(config.models[0].defaultEffort, "low");
});

test("an official effort list makes a model editable even without supports_reasoning", () => {
	const { catalog } = mergeCatalog([{
		id: "efforts-only",
		supports_reasoning: false,
		metadata: { reasoning_efforts: [{ id: "low" }, { id: "high" }] }
	}], new Map());
	const resolved = resolveEntry("efforts-only", undefined, catalog);
	assert.equal(resolved.reasoning, true);
	assert.deepEqual(resolved.availableEfforts, ["low", "high"]);
	assert.deepEqual(resolved.selectedEfforts, ["low", "high"]);
});

test("buildActivationUrl builds the canonical authorization link with deviceId and userCode", () => {
	assert.equal(
		buildActivationUrl({
			region: "cn",
			activationUrl: "https://go.opendesign.cn/cloud/cli/activate",
			deviceId: "dev-1",
			userCode: "ABCD-1234"
		}),
		"https://go.opendesign.cn/cloud/cli/activate?deviceId=dev-1&userCode=ABCD-1234"
	);
	assert.equal(
		buildActivationUrl({
			region: "cn",
			activationUrl: "https://example.com/other?ignored=1",
			deviceId: "dev&2",
			userCode: "U+1"
		}),
		"https://go.opendesign.cn/cloud/cli/activate?deviceId=dev%262&userCode=U%2B1"
	);
	assert.equal(
		buildActivationUrl({
			region: "inter",
			activationUrl: "https://open-design.ai/cloud/cli/activate?deviceId=d1",
			deviceId: "d1",
			userCode: "u1"
		}),
		"https://open-design.ai/cloud/cli/activate?deviceId=d1&userCode=u1"
	);
});

test("a gateway default effort provides the published reasoning levels when no list is present", () => {
	const { catalog } = mergeCatalog([{
		id: "reasoning-without-levels",
		supports_reasoning: true,
		metadata: { reasoning_effort: "medium" }
	}], new Map());
	const resolved = resolveEntry("reasoning-without-levels", undefined, catalog);
	assert.equal(resolved.reasoning, true);
	assert.deepEqual(resolved.availableEfforts, ["low", "medium", "high"]);
	assert.deepEqual(resolved.selectedEfforts, ["low", "medium", "high"]);
	assert.deepEqual(resolved.efforts, ["low", "medium", "high"]);
	const info = buildModelInfo({
		provider: "opendesign-go",
		id: "reasoning-without-levels",
		resolved,
		config: DEFAULT_CONFIG
	});
	assert.deepEqual(info.reasoning.efforts.map((effort) => effort.name), ["off", "low", "medium", "high"]);
	assert.equal(resolved.defaultEffort, "high");
});

test("fallback reasoning levels follow each published model family", () => {
	const cases = [
		["deepseek-v4.1-flash", "high", ["low", "medium", "high", "max"]],
		["deepseek-v4.1-flash-1214", "high", ["low", "medium", "high", "max"]],
		["kimi-k3.1-pro", "high", ["low", "medium", "high", "max"]],
		["glm-5.4", "high", ["low", "medium", "high"]],
		["qwen3.7-max", "medium", ["low", "medium", "high"]],
		["other-reasoner", "medium", ["low", "medium", "high"]]
	];
	for (const [id, defaultEffort, expected] of cases) {
		const { catalog } = mergeCatalog([{
			id,
			supports_reasoning: true,
			metadata: { reasoning_effort: defaultEffort }
		}], new Map());
		const resolved = resolveEntry(id, undefined, catalog);
		assert.deepEqual(resolved.availableEfforts, expected, id);
		assert.equal(resolved.defaultEffort, expected[expected.length - 1], id);
	}
	const { catalog: explicit } = mergeCatalog([{
		id: "deepseek-v4.1-flash",
		supports_reasoning: true,
		metadata: { reasoning_effort: "high", supported_reasoning_efforts: ["low", "high"] }
	}], new Map());
	assert.deepEqual(resolveEntry("deepseek-v4.1-flash", undefined, explicit).availableEfforts, ["low", "high"]);
	assert.equal(resolveEntry("deepseek-v4.1-flash", undefined, explicit).defaultEffort, "high");
});

test("refreshing the official catalog shows new levels while preserving an edited selection", () => {
	const first = mergeCatalog([{
		id: "m",
		supports_reasoning: true,
		reasoning_efforts: ["a", "b", "c", "d"]
	}], new Map());
	const untouched = composeModelEntry(catalogEntryFields("m", first.catalog), undefined, "m");
	assert.deepEqual(untouched.efforts, ["a", "b", "c", "d"]);
	assert.equal(untouched.selectedEfforts, undefined);

	const chosen = composeModelEntry(catalogEntryFields("m", first.catalog), untouched, {
		selectedEfforts: ["a", "c", "d"]
	});
	assert.deepEqual(chosen.selectedEfforts, ["a", "c", "d"]);

	const second = mergeCatalog([{
		id: "m",
		supports_reasoning: true,
		metadata: { reasoning: { levels: ["a", "b", "c", "d", "e"] } }
	}], new Map());
	const refreshed = composeModelEntry(catalogEntryFields("m", second.catalog), chosen, "m");
	assert.deepEqual(refreshed.efforts, ["a", "b", "c", "d", "e"]);
	assert.deepEqual(refreshed.selectedEfforts, ["a", "c", "d"]);
	const resolved = resolveEntry("m", refreshed, second.catalog);
	assert.deepEqual(resolved.availableEfforts, ["a", "b", "c", "d", "e"]);
	assert.deepEqual(resolved.selectedEfforts, ["a", "c", "d"]);
	assert.deepEqual(resolved.efforts, ["a", "c", "d"]);
	assert.deepEqual(
		buildModelInfo({ provider: "opendesign-go", id: "m", resolved, config: DEFAULT_CONFIG }).reasoning.efforts.map((effort) => effort.name),
		["off", "a", "c", "d"]
	);

	const untouchedRefreshed = composeModelEntry(catalogEntryFields("m", second.catalog), untouched, "m");
	assert.equal(untouchedRefreshed.selectedEfforts, undefined);
	const untouchedResolved = resolveEntry("m", untouchedRefreshed, second.catalog);
	assert.deepEqual(untouchedResolved.availableEfforts, ["a", "b", "c", "d", "e"]);
	assert.deepEqual(untouchedResolved.selectedEfforts, ["a", "b", "c", "d", "e"]);

	const third = mergeCatalog([{
		id: "m",
		supports_reasoning: true,
		efforts: ["a", "b", "c", "e"]
	}], new Map());
	const refreshedAgain = composeModelEntry(catalogEntryFields("m", third.catalog), refreshed, "m");
	assert.deepEqual(refreshedAgain.efforts, ["a", "b", "c", "e", "d"]);
	assert.deepEqual(refreshedAgain.selectedEfforts, ["a", "c", "d"]);
    const resolvedAgain = resolveEntry("m", refreshedAgain, third.catalog);
	assert.deepEqual(resolvedAgain.availableEfforts, ["a", "b", "c", "e", "d"]);
	assert.deepEqual(resolvedAgain.selectedEfforts, ["a", "c", "d"]);
});

test("servedEntries omits disabled models and preserves configured order", () => {
	const configured = [
		{ id: "d", enabled: true },
		{ id: "b", enabled: false },
		{ id: "a", enabled: true },
		{ id: "no-levels", enabled: true, selectedEfforts: [] }
	];
	assert.deepEqual(servedEntries(configured, "selected", ["a", "b", "c", "d"]).map((entry) => entry.id), ["d", "a", "no-levels"]);
	assert.deepEqual(servedEntries(configured, "catalog", ["a", "b", "c", "d"]).map((entry) => entry.id), ["d", "a", "no-levels"]);
	assert.deepEqual(servedEntries([], "selected", ["a", "b"]), []);
	assert.deepEqual(servedEntries([], "catalog", ["a", "b"]).map((entry) => entry.id), ["a", "b"]);
	assert.deepEqual(servedEntries([{ id: "x", enabled: true, selectedEfforts: [] }], "selected", []).map((entry) => entry.id), ["x"]);
	assert.deepEqual(servedEntries([{ id: "y", enabled: true, selectedEfforts: ["low"] }], "selected", []).map((entry) => entry.id), ["y"]);
});

test("model storage keeps only enabled models and drops the runtime enabled flag", () => {
	const raw = [
		{ id: "a", name: "A", enabled: true, efforts: ["low", "high"], selectedEfforts: ["low"] },
		{ id: "b", name: "B", enabled: false },
		{ id: "c", name: "C" }
	];
	assert.deepEqual(modelEntryForStorage(raw[0]), { id: "a", name: "A", efforts: ["low", "high"], selectedEfforts: ["low"] });
	assert.deepEqual(enabledModelEntries(raw), [
		{ id: "a", name: "A", efforts: ["low", "high"], selectedEfforts: ["low"] },
		{ id: "c", name: "C" }
	]);
});

test("model preference updates add enabled entries and remove disabled entries", () => {
	const existing = [
		{ id: "kept", name: "Kept", enabled: true, efforts: ["low", "high"] },
		{ id: "removed", name: "Removed", enabled: true },
		{ id: "stale", name: "Stale", enabled: true },
		{ id: "legacy-off", name: "Legacy", enabled: false }
	];
	const items = [
		{ id: "kept", enabled: true, selectedEfforts: ["high"] },
		{ id: "removed", enabled: false },
		{ id: "added", enabled: true, selectedEfforts: [] },
		{ id: "ignored-off", enabled: false }
	];
	const enabledEntries = [
		{ id: "kept", name: "Kept", enabled: true, efforts: ["low", "high"], selectedEfforts: ["high"] },
		{ id: "added", name: "Added", enabled: true, efforts: ["low", "high"], selectedEfforts: [] }
	];
	assert.deepEqual(mergeModelStorage(items, existing, enabledEntries), [
		{ id: "kept", name: "Kept", efforts: ["low", "high"], selectedEfforts: ["high"] },
		{ id: "added", name: "Added", efforts: ["low", "high"], selectedEfforts: [] },
		{ id: "stale", name: "Stale" }
	]);
});

test("removing the reasoning effort used by a session requires reselecting the model", () => {
	const models = [
		{ id: "m", selectedEfforts: ["low", "medium"] },
		{ id: "untouched" }
	];
	assert.equal(selectionNeedsReselect({ provider: "opendesign-go", model: "m", reasoningEffort: "high" }, "opendesign-go", models), true);
	assert.equal(selectionNeedsReselect({ provider: "opendesign-go", model: "m", reasoningEffort: "low" }, "opendesign-go", models), false);
	assert.equal(selectionNeedsReselect({ provider: "opendesign-go", model: "m", reasoningEffort: "off" }, "opendesign-go", models), false);
	assert.equal(selectionNeedsReselect({ provider: "opendesign-go", model: "m" }, "opendesign-go", models), false);
	assert.equal(selectionNeedsReselect({ provider: "other", model: "m", reasoningEffort: "high" }, "opendesign-go", models), false);
	assert.equal(selectionNeedsReselect({ provider: "opendesign-go", model: "untouched", reasoningEffort: "high" }, "opendesign-go", models), false);
});

test("unconfigured models start disabled under an explicit selection", () => {
	assert.equal(modelEnabledByDefault(undefined, "selected", 0), false);
	assert.equal(modelEnabledByDefault(undefined, "selected", 3), false);
	assert.equal(modelEnabledByDefault(undefined, "catalog", 0), true);
	assert.equal(modelEnabledByDefault(undefined, "catalog", 3), false);
	assert.equal(modelEnabledByDefault({ enabled: false }, "catalog", 0), false);
	assert.equal(modelEnabledByDefault({ enabled: true }, "selected", 3), true);
});

test("quota windows support arbitrary durations and plans without a 5-hour window", async () => {
	assert.equal(windowLabel(18000, "zh"), "5 小时");
	assert.equal(windowLabel(604800, "en"), "7 days");
	assert.equal(windowLabel(1209600, "zh"), "14 天");
	assert.equal(windowLabel(1209600, "en"), "14 days");
	assert.equal(windowLabel(2592000, "zh"), "30 天");
	assert.equal(windowLabel(2592000, "en"), "30 days");
	assert.equal(windowLabel(900, "zh"), "15 分钟");
	assert.equal(windowLabel(0, "zh"), "窗口");

	const now = 1_790_000_000_000;
	const fetchImpl = async (url) => ({
		ok: true,
		status: 200,
		json: async () => url.includes("/billing/preflight")
			? {
				codingPlan: {
					tier: "pro",
					windows: [
						{ durationSeconds: 1209600, limitCredits: 10_000, remainingCredits: 7_500, resetsAt: now + 13 * 86400000 },
						{ durationSeconds: 2592000, limitCredits: 50_000, remainingCredits: 20_000, resetsAt: now + 29 * 86400000 }
					]
				}
			}
			: {}
	});
	const quota = await readAccountQuota({ controlKey: "ctrl-test", workspaceId: "ws-test", fetchImpl, now, region: "cn" });
	assert.equal(quota.ok, true);
	assert.equal(quota.plan.name, "OpenDesign Coding Plan · Pro");
	assert.deepEqual(quota.windows.map((window) => window.label), ["14 天", "30 天"]);
	assert.equal(quota.windows.some((window) => window.durationSeconds === 18000), false);
});

test("quota exhaustion probe responses are classified as unavailable, not available", () => {
	const base = { ok: true, status: 429, api: "openai-completions", model: "m" };
	assert.equal(classifyProbeAvailability({ ...base, detail: "当前请求的额度已用尽", availability: "available" }).availability, "unavailable");
	assert.equal(classifyProbeAvailability({ ...base, status: 400, detail: "insufficient quota", availability: "available" }).availability, "unavailable");
	assert.equal(classifyProbeAvailability({ ...base, status: 402, detail: "payment required", availability: "available" }).availability, "unavailable");
	assert.equal(classifyProbeAvailability({ ...base, status: 429, detail: "Too Many Requests", availability: "available" }).availability, "unavailable");
	assert.equal(classifyProbeAvailability({ ...base, status: 400, detail: "messages field required", availability: "available" }).availability, "available");
	assert.equal(classifyProbeAvailability({ ...base, status: 0, detail: "timeout", availability: "unknown" }).availability, "unknown");
});

test("pay-as-you-go and combined accounts expose the real wallet balance and coding-plan windows", async () => {
	const now = 1_790_000_000_000;
	const expiry = now + 320 * 86400000 + 5 * 3600000;
	const combinedFetch = async (url) => ({
		ok: true,
		status: 200,
		json: async () => url.includes("/billing/preflight")
			? {
				codingPlan: {
					tier: "go",
					windows: [
						{ durationSeconds: 18000, limitCredits: 1000, remainingCredits: 700, resetsAt: now + 2 * 3600000 },
						{ durationSeconds: 604800, limitCredits: 10000, remainingCredits: 5000, resetsAt: now + 3 * 86400000 }
					]
				}
			}
			: { balanceUsd: 12.34, membershipTier: "go", subscriptionCurrentPeriodEnd: expiry }
	});
	const combined = await readAccountQuota({ controlKey: "ctrl-test", workspaceId: "ws-test", fetchImpl: combinedFetch, now });
	assert.equal(combined.ok, true);
	assert.equal(combined.billing, "both");
	assert.equal(combined.tier, "go");
	assert.equal(combined.windows.length, 2);
	assert.equal(combined.plan.currentPeriodEnd, expiry);
	assert.equal(combined.wallet.balanceUsd, 12.34);
	const fetchImpl = async (url) => ({
		ok: true,
		status: 200,
		json: async () => url.includes("/billing/preflight")
			? { codingPlan: null, balanceUsd: 56.78 }
			: { balanceUsd: 56.78, membershipTier: null }
	});
	const real = await readAccountQuota({ controlKey: "ctrl-test", workspaceId: "ws-test", fetchImpl, now, region: "inter" });
	assert.equal(real.ok, true);
	assert.equal(real.billing, "payg");
	assert.equal(real.error, null);
	assert.deepEqual(real.windows, []);
	assert.equal(real.wallet.balanceUsd, 56.78);
	const cnFetch = async (url) => ({
		ok: true,
		status: 200,
		json: async () => url.includes("/billing/preflight")
			? { codingPlan: null, balanceCny: 66.66 }
			: { balanceCny: 66.66, currency: "CNY", membershipTier: null }
	});
	const cn = await readAccountQuota({ controlKey: "ctrl-test", workspaceId: "ws-test", fetchImpl: cnFetch, now, region: "cn" });
	assert.equal(cn.ok, true);
	assert.equal(cn.billing, "payg");
	assert.equal(cn.error, null);
	assert.equal(cn.wallet.balanceCny, 66.66);
	assert.equal(cn.wallet.currency, "CNY");
});

test("model multiplier is normalized from the live model list and pricing catalog", async () => {
	const live = mergeCatalog([
		{ id: "live-multiplier", multiplier: 0.2 },
		{ id: "metadata-multiplier", metadata: { multiplier: "0.5" } },
		{ id: "priced-multiplier" },
		{ id: "contribution-multiplier" }
	], new Map([[squashId("priced-multiplier"), { id: "priced-multiplier", creditMultiplier: 0.3 }]]));
	assert.equal(live.catalog.get("live-multiplier").multiplier, 0.2);
	assert.equal(live.catalog.get("metadata-multiplier").multiplier, 0.5);
	assert.equal(live.catalog.get("priced-multiplier").multiplier, 0.3);
	assert.equal(resolveEntry("live-multiplier", undefined, live.catalog).multiplier, 0.2);
	const cnFetch = async (url) => ({
		ok: true,
		status: 200,
		json: async () => url.includes("/public/model-prices")
			? { data: [{ model: "deepseek-v4.1-flash", apiWalletRate: { multiplier: "0.2" } }] }
			: {
				plans: [{
					tier: "go",
					models: [{ slug: "deepseek-v4-1-flash", name: "DeepSeek V4.1 Flash", type: "llm" }],
					codingPlan: { models: [{ slug: "deepseek-v4-1-flash", name: "DeepSeek V4.1 Flash", type: "llm", contributionMultiplier: 0.5 }] }
				}]
			}
	});
	const cnPlans = await fetchPlans({ fetchImpl: cnFetch, region: "cn" });
	assert.equal(cnPlans.models.get(squashId("deepseek-v4-1-flash")).multiplier, 0.2);
});

test("reset cards keep their type label from the API", async () => {
	const now = 1_790_000_000_000;
	const fetchImpl = async () => ({
		ok: true,
		status: 200,
		json: async () => ({
			items: [
				{ id: "card-1", state: "available", sourceLabel: "完全重置", expiresAt: now + 86400000 },
				{ id: "card-2", state: "available", sourceLabel: "invitee reward", name: "invitee reward", type: "FULL_RESET", expiresAt: now + 2 * 86400000 },
				{ id: "card-3", state: "available", cardType: "partial_reset", expiresAt: now + 3 * 86400000 },
				{ id: "card-4", state: "available", sourceLabel: "invitee reward", expiresAt: now + 4 * 86400000 }
			]
		})
	});
	const result = await fetchResetCards("ctrl-test", { fetchImpl, now });
	assert.equal(result.ok, true);
	assert.deepEqual(result.cards.map((card) => [card.id, card.label]), [
		["card-1", "完全重置"],
		["card-2", "完全重置"],
		["card-3", "部分重置"],
		["card-4", "完全重置"]
	]);
});

test("config schema preserves enabled and selectedEfforts per model", () => {
	const config = Config({
		...DEFAULTS,
		models: [
			{ id: "a", enabled: false, efforts: ["low", "high"], selectedEfforts: ["low"] },
			{ id: "b", efforts: ["low", "high"], selectedEfforts: [] }
		]
	});
	assert.equal(config.models[0].enabled, false);
	assert.deepEqual(config.models[0].selectedEfforts, ["low"]);
	assert.deepEqual(config.models[1].selectedEfforts, []);
	assert.throws(() => Config({ ...DEFAULTS, models: [{ id: "x", selectedEfforts: [1] }] }), /selectedEfforts/);
	assert.throws(() => Config({ ...DEFAULTS, models: [{ id: "x", enabled: "yes" }] }), /enabled/);
});

test("first-run configuration keeps both stations disabled", () => {
	const config = Config({});
	assert.equal(config.cnEnabled, false);
	assert.equal(config.interEnabled, false);
	assert.equal(config.modelSource, "selected");
	assert.equal(config.cnModelSource, "selected");
	assert.deepEqual(config.models, []);
	assert.deepEqual(config.cnModels, []);
	assert.equal(Config({ cnEnabled: true, interEnabled: false }).cnEnabled, true);
	assert.equal(Config({ cnEnabled: true, interEnabled: false }).interEnabled, false);
});

test("region ids accept only cn and inter", () => {
	assert.equal(parseRegion("cn"), "cn");
	assert.equal(parseRegion("inter"), "inter");
	assert.equal(parseRegion("other"), null);
	assert.equal(parseRegion("en"), null);
	assert.equal(parseRegion(undefined), null);
	assert.equal(normalizeRegion("cn"), "cn");
	assert.equal(normalizeRegion("inter"), "inter");
	assert.equal(normalizeRegion("unknown"), "inter");
});

test("config schema persists connection test results per service station", () => {
	const config = Config({
		...DEFAULTS,
		connectionTestState: "success",
		connectionTestError: "",
		connectionTestBaseURL: "https://inter.example/v1",
		cnConnectionTestState: "error",
		cnConnectionTestError: "gateway timeout",
		cnConnectionTestBaseURL: "https://cn.example/v1"
	});
	assert.equal(config.connectionTestState, "success");
	assert.equal(config.connectionTestBaseURL, "https://inter.example/v1");
	assert.equal(config.cnConnectionTestState, "error");
	assert.equal(config.cnConnectionTestError, "gateway timeout");
	assert.equal(config.cnConnectionTestBaseURL, "https://cn.example/v1");
	assert.throws(() => Config({ ...DEFAULTS, connectionTestState: "testing" }), /connectionTestState/);
	assert.throws(() => Config({ ...DEFAULTS, cnConnectionTestState: "unknown" }), /cnConnectionTestState/);
});
