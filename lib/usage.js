// @ts-check
/**
 * OpenDesign account quota: coding-plan rolling windows and API wallet
 * balances read from the control plane with the account control key.
 *
 * @module dsh-opendesign-connect/usage
 */

import { homedir } from "node:os";
import { join } from "node:path";

import { fetchCurrentWorkspace } from "./auth.js";
import { controlApiOrigin, normalizeRegion } from "./regions.js";

/** Where plugin runtime state lives (DSH home, overridable via DSH_HOME). */
export function dshHome(env = process.env) {
	return env.DSH_HOME !== undefined && env.DSH_HOME.length > 0 ? env.DSH_HOME : join(homedir(), ".dsh");
}

/**
 * A human label for one rolling window from its duration. Unknown durations
 * are formatted generically (days, hours, minutes, or seconds), so plans with
 * 14-day, 30-day, or any other window lengths are labelled without a fixed table.
 * @param {unknown} durationSeconds
 * @param {"zh"|"en"} [locale]
 * @returns {string}
 */
export function windowLabel(durationSeconds, locale = "zh") {
	const seconds = typeof durationSeconds === "number" ? durationSeconds : Number(durationSeconds);
	const en = locale === "en";
	if (!Number.isFinite(seconds) || seconds <= 0) return en ? "window" : "窗口";
	const unit = (value, singular, plural, zh) => en
		? `${value} ${value === 1 ? singular : plural}`
		: `${value} ${zh}`;
	if (seconds >= 86400 && seconds % 86400 === 0) {
		const days = Math.round(seconds / 86400);
		return unit(days, "day", "days", "天");
	}
	if (seconds >= 3600 && seconds % 3600 === 0) {
		const hours = Math.round(seconds / 3600);
		return unit(hours, "hour", "hours", "小时");
	}
	if (seconds >= 60 && seconds % 60 === 0) {
		const minutes = Math.round(seconds / 60);
		return unit(minutes, "minute", "minutes", "分钟");
	}
	const secs = Math.round(seconds);
	return unit(secs, "second", "seconds", "秒");
}

/**
 * A reset instant as epoch milliseconds, tolerating seconds, milliseconds and
 * date strings. A non-positive value means "no reset scheduled".
 * @param {unknown} value
 * @returns {number|null}
 */
function timestamp(value) {
	if (typeof value === "number" && Number.isFinite(value)) {
		if (value <= 0) return null;
		return value < 1e11 ? value * 1000 : value;
	}
	if (typeof value === "string" && value.length > 0) {
		const parsed = Date.parse(value);
		return Number.isNaN(parsed) ? null : parsed;
	}
	return null;
}

/**
 * One numeric field, accepting numbers and numeric strings.
 * @param {unknown} value
 * @returns {number|undefined}
 */
function numeric(value) {
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value === "string" && value.trim().length > 0) {
		const parsed = Number(value);
		if (Number.isFinite(parsed)) return parsed;
	}
	return undefined;
}

/**
 * Normalize one raw window into the shape the card renders. A window without a
 * usable limit is dropped: a bar with no denominator cannot be drawn honestly.
 * @param {Record<string, unknown>} raw
 * @param {number} [index]
 * @param {"zh"|"en"} [locale]
 * @returns {Record<string, any>|undefined}
 */
function normalizeWindow(raw, index = 0, locale = "zh") {
	if (raw === null || typeof raw !== "object") return undefined;
	const source = /** @type {Record<string, any>} */ (raw);
	const duration = numeric(source.durationSeconds) ?? numeric(source.windowSeconds);
	const limit = numeric(source.limitCredits) ?? numeric(source.limit) ?? numeric(source.cap);
	const used = numeric(source.usedCredits) ?? numeric(source.used) ?? 0;
	const remaining = numeric(source.remainingCredits) ?? numeric(source.remaining) ?? (limit !== undefined ? Math.max(0, limit - used) : undefined);
	if (limit === undefined || limit <= 0 || remaining === undefined) return undefined;
	const percent = Math.max(0, Math.min(100, (remaining / limit) * 100));
	return {
		id: typeof source.id === "string" && source.id.length > 0
			? source.id
			: `${duration !== undefined ? duration : index}`,
		label: windowLabel(duration, locale),
		used,
		limit,
		remaining,
		percent,
		// Remaining percentage is the gateway shape; `usedPercent` is the
		// normalized used percentage shown as a filling progress bar.
		usedPercent: 100 - percent,
		resetAt: timestamp(source.resetsAt) ?? timestamp(source.resetAt),
		durationSeconds: duration ?? null
	};
}

/**
 * The whole quota snapshot from a list of raw windows plus optional plan and
 * wallet facts. Every number is passed through unmodified: the credits/`USD`
 * conversion is a display convenience, labelled as such on the card.
 * @param {{ windows?: unknown, plan?: unknown, wallet?: unknown, source: string, error?: string|null, locale?: "zh"|"en", now?: number }} input
 * @returns {Record<string, any>}
 */
function normalizeQuota({ windows, plan, wallet, source, error = null, locale = "zh", now = Date.now() }) {
	const list = Array.isArray(windows) ? windows : [];
	const normalized = list
		.map((raw, index) => normalizeWindow(raw, index, locale))
		.filter((entry) => entry !== undefined)
		.sort((left, right) => (left.durationSeconds ?? 0) - (right.durationSeconds ?? 0));
	/** @type {Record<string, any>|null} */
	let normalizedPlan = null;
	if (plan !== null && typeof plan === "object") {
		const planSource = /** @type {Record<string, any>} */ (plan);
		if (typeof planSource.id === "string" && planSource.id.length > 0) {
			normalizedPlan = {
				id: planSource.id,
				name: typeof planSource.name === "string" && planSource.name.length > 0 ? planSource.name : planSource.id,
				status: typeof planSource.status === "string" ? planSource.status : null,
				currentPeriodEnd: timestamp(planSource.currentPeriodEnd),
				daysLeft: timestamp(planSource.currentPeriodEnd) === null
					? null
					: Math.max(0, Math.ceil((/** @type {number} */ (timestamp(planSource.currentPeriodEnd)) - now) / 86400000))
			};
		}
	}
	return {
		ok: normalized.length > 0,
		source,
		windows: normalized,
		plan: normalizedPlan,
		wallet: wallet === null || typeof wallet !== "object" ? null : {
			balanceUsd: numeric(/** @type {any} */ (wallet).balanceUsd) ?? null,
			balanceCny: numeric(/** @type {any} */ (wallet).balanceCny ?? /** @type {any} */ (wallet).balanceCNY) ?? null,
			currency: typeof /** @type {any} */ (wallet).currency === "string" ? /** @type {any} */ (wallet).currency.toUpperCase() : null
		},
		asOf: now,
		error
	};
}

/**
 * Read coding-plan windows and wallet balance with the account control key.
 * Uses GET /api/v1/workspaces/current, /billing/preflight and /billing/summary.
 */
export async function readAccountQuota({ controlKey, workspaceId = "", timeoutMs = 20000, fetchImpl = fetch, locale = "zh", now = Date.now(), region = "global" }) {
	if (typeof controlKey !== "string" || controlKey.length === 0) {
		return normalizeQuota({ source: "account", locale, error: "not signed in to an OpenDesign account" });
	}
	const headers = {
		accept: "application/json",
		authorization: `Bearer ${controlKey}`,
		"user-agent": "dsh-opendesign-connect/0.0.2"
	};
	try {
		const regionId = normalizeRegion(region);
		let id = workspaceId;
		if (id.length === 0) id = (await fetchCurrentWorkspace({ controlKey, fetchImpl, timeoutMs, region: regionId })).id;
		const base = `${controlApiOrigin(regionId)}/api/v1`;
		const preRes = await fetchImpl(`${base}/workspaces/${encodeURIComponent(id)}/billing/preflight`, {
			headers,
			signal: AbortSignal.timeout(timeoutMs)
		});
		if (preRes.status === 401 || preRes.status === 403) {
			return normalizeQuota({ source: "account", locale, error: "OpenDesign refused the account sign-in — sign in again", now });
		}
		if (!preRes.ok) throw new Error(`the Design Plan read answered ${preRes.status}`);
		const pre = /** @type {Record<string, any>} */ (await preRes.json());
		// the summary is supplementary: its failure must not lose the windows
		let summary = /** @type {Record<string, any>|null} */ (null);
		try {
			const summaryRes = await fetchImpl(`${base}/billing/summary`, { headers, signal: AbortSignal.timeout(timeoutMs) });
			if (summaryRes.ok) summary = /** @type {Record<string, any>} */ (await summaryRes.json());
		} catch {
			summary = null;
		}
		const plan = pre?.codingPlan ?? null;
		const tier = typeof plan?.tier === "string" && plan.tier.length > 0 ? plan.tier : "";
		const membership = typeof summary?.membershipTier === "string" ? summary.membershipTier : "";
		const tierLabel = tier || membership;
		const planName = tierLabel.length > 0 ? `OpenDesign Coding Plan · ${tierLabel.charAt(0).toUpperCase()}${tierLabel.slice(1)}` : "OpenDesign Coding Plan";
		const quota = normalizeQuota({
			windows: plan?.windows ?? [],
			plan: {
				...(tierLabel.length > 0 ? { id: tierLabel } : { id: "account" }),
				name: planName,
				...(typeof summary?.subscriptionStatus === "string" ? { status: summary.subscriptionStatus } : {}),
				...(summary?.subscriptionCurrentPeriodEnd !== undefined ? { currentPeriodEnd: summary.subscriptionCurrentPeriodEnd } : {})
			},
			wallet: {
				...(pre?.balanceUsd !== undefined ? { balanceUsd: pre.balanceUsd } : summary?.balanceUsd !== undefined ? { balanceUsd: summary.balanceUsd } : {}),
				...(pre?.balanceCny !== undefined ? { balanceCny: pre.balanceCny } : pre?.balanceCNY !== undefined ? { balanceCny: pre.balanceCNY } : summary?.balanceCny !== undefined ? { balanceCny: summary.balanceCny } : summary?.balanceCNY !== undefined ? { balanceCny: summary.balanceCNY } : {}),
				...(typeof summary?.currency === "string" ? { currency: summary.currency } : typeof pre?.currency === "string" ? { currency: pre.currency } : {})
			},
			source: "account",
			locale,
			now
		});
		if (tierLabel.length > 0) quota.tier = tierLabel;
		const codingWindows = Array.isArray(plan?.windows) ? plan.windows : [];
		const walletKnown = quota.wallet !== null && (quota.wallet.balanceUsd !== null || quota.wallet.balanceCny !== null);
		const hasPlan = quota.windows.length > 0;
		if (hasPlan && walletKnown) {
			quota.ok = true;
			quota.billing = "both";
			quota.error = null;
		} else if (walletKnown) {
			quota.ok = true;
			quota.billing = "payg";
			quota.error = null;
		} else if (hasPlan) {
			quota.billing = "coding";
		} else if (plan !== null && plan.eligible === false && quota.windows.length === 0) {
			quota.error = "This account has no Design Plan allowance; requests draw on the wallet balance.";
		}
		return quota;
	} catch (error) {
		return normalizeQuota({ source: "account", locale, error: error instanceof Error ? error.message : String(error), now });
	}
}
