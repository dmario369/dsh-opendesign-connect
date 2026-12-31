// @ts-check
/**
 * OpenDesign device-authorization sign-in: start authorization, poll for approval and read the active workspace.
 */

import { controlApiOrigin, normalizeRegion } from "./regions.js";

/** Client version sent with device authorization. */
const CLI_VERSION = "0.1.4";

const USER_AGENT = "dsh-opendesign-connect/0.0.9";

/** @param {unknown} value */
const text = (value) => (typeof value === "string" && value.trim().length > 0 ? value.trim() : "");

/**
 * @param {unknown} value
 * @returns {Record<string, any>}
 */
async function readJson(response) {
	try {
		const body = await response.json();
		return body !== null && typeof body === "object" ? /** @type {Record<string, any>} */ (body) : {};
	} catch {
		return {};
	}
}

/**
 * Validate the control plane's start answer into the device descriptor the
 * poller needs. Absent required fields make the start fail rather than poll a
 * half-valid authorization.
 * @param {Record<string, any>} body
 * @returns {{ deviceId: string, deviceSecret: string, userCode: string, activationUrl: string, interval: number, expiresAt: number }}
 */
function normalizeDeviceStart(body) {
	const deviceId = text(body?.deviceId);
	const deviceSecret = text(body?.deviceSecret);
	if (!deviceId || !deviceSecret) throw new Error("the control plane answered without a device authorization");
	const interval = Number(body?.pollIntervalSeconds);
	const expiresAt = Date.parse(String(body?.expiresAt ?? ""));
	return {
		deviceId,
		deviceSecret,
		userCode: text(body?.userCode),
		activationUrl: text(body?.activationUrl),
		interval: Number.isFinite(interval) && interval > 0 ? interval : 2,
		expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now() + 10 * 60_000
	};
}

/** Canonical activation page for each service station. */
const ACTIVATION_URLS = Object.freeze({
	cn: "https://go.opendesign.cn/cloud/cli/activate",
	inter: "https://open-design.ai/cloud/cli/activate"
});

/**
 * Build the browser activation link copied by the settings card. The China
 * station always uses its canonical activation page; the international station
 * keeps the URL the control plane returned when one is present. Missing deviceId/userCode query
 * parameters are filled from the pending authorization.
 *
 * @param {{ region?: unknown, activationUrl?: unknown, deviceId?: unknown, userCode?: unknown }} [state]
 * @returns {string}
 */
export function buildActivationUrl({ region, activationUrl, deviceId, userCode } = {}) {
	const regionId = normalizeRegion(region);
	const returned = typeof activationUrl === "string" && activationUrl.trim().length > 0 ? activationUrl.trim() : "";
	const base = regionId === "cn"
		? ACTIVATION_URLS.cn
		: returned.length > 0 ? returned : ACTIVATION_URLS.inter;
	if (!base) return "";
	try {
		const url = new URL(base);
		if (typeof deviceId === "string" && deviceId.length > 0) url.searchParams.set("deviceId", deviceId);
		if (typeof userCode === "string" && userCode.length > 0) url.searchParams.set("userCode", userCode);
		return url.toString();
	} catch {
		return base;
	}
}

/**
 * Open a device authorization. `host` is this computer's OS hostname; the
 * control plane shows it on the approval page so the user can recognize the machine.
 * @param {{ fetchImpl?: typeof fetch, hostname?: string, timeoutMs?: number, region?: unknown }} [options]
 * @returns {Promise<{ deviceId: string, deviceSecret: string, userCode: string, activationUrl: string, interval: number, expiresAt: number }>}
 */
export async function startDeviceAuthorization({ fetchImpl = fetch, hostname, timeoutMs = 20000, region = "inter" } = {}) {
	let name = "";
	try {
		const { hostname: osHostname } = await import("node:os");
		name = String((hostname ?? osHostname()) ?? "").trim();
	} catch {
		name = "";
	}
	if (!name) throw new Error("the computer's hostname could not be read for the sign-in");
	const res = await fetchImpl(`${controlApiOrigin(normalizeRegion(region))}/api/v1/cli/device-authorizations`, {
		method: "POST",
		headers: {
			accept: "application/json",
			"content-type": "application/json",
			"user-agent": USER_AGENT
		},
		body: JSON.stringify({ cliVersion: CLI_VERSION, host: name, profile: "prod" }),
		signal: AbortSignal.timeout(timeoutMs)
	});
	const body = await readJson(res);
	if (!res.ok) {
		const message = text(body?.error?.message) || text(body?.message) || text(body?.error) || `HTTP ${res.status}`;
		throw new Error(`sign-in could not start: the control plane answered ${res.status} (${message})`);
	}
	return normalizeDeviceStart(body);
}

/**
 * Poll one device authorization once.
 *
 * The caller waits `interval` seconds between polls. A pending answer (or an
 * unrecognized 2xx/429/5xx answer) is reported as `pending`; network failures
 * reject and the caller may simply poll again. Expiry, refusal and denial are
 * terminal and say why.
 * @param {{ deviceId: string, deviceSecret: string }} device
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, region?: unknown }} [options]
 * @returns {Promise<{ state: "pending" } | { state: "approved", runtimeKey: string, controlKey: string, email: string, uid: string, accountId: string } | { state: "expired"|"denied"|"error", error: string }>}
 */
export async function pollDeviceAuthorization(device, { fetchImpl = fetch, timeoutMs = 20000, region = "inter" } = {}) {
	const res = await fetchImpl(
		`${controlApiOrigin(normalizeRegion(region))}/api/v1/cli/device-authorizations/${encodeURIComponent(device.deviceId)}/token`,
		{
			method: "POST",
			headers: { accept: "application/json", "content-type": "application/json", "user-agent": USER_AGENT },
			body: JSON.stringify({ deviceSecret: device.deviceSecret }),
			signal: AbortSignal.timeout(timeoutMs)
		}
	);
	const body = await readJson(res);
	const user = body?.user ?? {};
	const runtimeKey = text(body?.runtimeKey) || text(user?.runtimeKey);
	const controlKey = text(body?.controlKey) || text(user?.controlKey);
	if (runtimeKey && controlKey) {
		const email = text(user?.email);
		const uid = text(user?.id) || text(user?.appUserId);
		return { state: "approved", runtimeKey, controlKey, email, uid, accountId: email || uid };
	}
	const status = String(body?.status ?? "").toLowerCase();
	if (res.status === 404 || ["expired", "canceled", "cancelled", "denied", "rejected"].includes(status)) {
		return { state: status === "denied" || status === "rejected" ? "denied" : "expired", error: `the sign-in request was ${status || "not found"} — start again` };
	}
	if (res.status === 401) {
		const why = text(body?.error) || text(body?.error?.message);
		return { state: "error", error: why === "invalid_device_secret" ? "the code is no longer valid — start again" : "the approval is no longer valid — start again" };
	}
	return { state: "pending" };
}

/**
 * Read the account's active workspace from the control plane with the control
 * key. `activeWorkspaceId` is used for billing reads; `workspaceId` is the
 * selected workspace fallback.
 * @param {{ controlKey: string, fetchImpl?: typeof fetch, timeoutMs?: number, region?: unknown }} input
 * @returns {Promise<{ id: string, activeId: string, selectedId: string, tier: string }>}
 */
export async function fetchCurrentWorkspace({ controlKey, fetchImpl = fetch, timeoutMs = 20000, region = "inter" }) {
	const res = await fetchImpl(`${controlApiOrigin(normalizeRegion(region))}/api/v1/workspaces/current`, {
		headers: { accept: "application/json", authorization: `Bearer ${controlKey}`, "user-agent": USER_AGENT },
		signal: AbortSignal.timeout(timeoutMs)
	});
	if (!res.ok) throw new Error(`the workspace read answered ${res.status}`);
	const body = await readJson(res);
	const active = text(body?.activeWorkspaceId);
	const selected = text(body?.workspaceId);
	const id = active || selected;
	if (!id) throw new Error("the account has no active workspace");
	return { id, activeId: active || selected, selectedId: selected || active, tier: text(body?.personalMembershipTier) };
}
