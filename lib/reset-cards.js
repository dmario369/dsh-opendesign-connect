// @ts-check
/**
 * OpenDesign reset cards: list spendable cards and spend one idempotently.
 * Endpoints: GET /api/v1/reset-cards, POST /api/v1/reset-cards/{cardId}/use, GET /api/v1/reset-operations/{operationId}.
 */

import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { controlApiOrigin, normalizeRegion } from "./regions.js";
import { dshHome } from "./usage.js";

const USER_AGENT = "dsh-opendesign-connect/0.1.1";
const CARDS_PATH = "/api/v1/reset-cards";

/** Friendly labels for common machine-readable reset-card types. */
const RESET_TYPE_LABELS = Object.freeze({
	full: "完全重置",
	full_reset: "完全重置",
	fullreset: "完全重置",
	full_reset_card: "完全重置",
	complete_full: "完全重置",
	complete: "完全重置",
	complete_reset: "完全重置",
	all: "完全重置",
	all_reset: "完全重置",
	reset_all: "完全重置",
	reset_full: "完全重置",
	reset: "完全重置",
	full_quota_reset: "完全重置",
	quota_full_reset: "完全重置",
	partial: "部分重置",
	partial_reset: "部分重置",
	partialreset: "部分重置",
	quota: "额度重置",
	quota_reset: "额度重置",
	credit: "额度重置",
	credits: "额度重置"
});

const RESET_TYPE_FIELDS = Object.freeze([
	"cardTypeLabel",
	"resetTypeLabel",
	"typeLabel",
	"cardType",
	"resetType",
	"resetTypeName",
	"typeName",
	"type"
]);

/**
 * Resolve the card's reset type from explicit type fields when the API adds
 * one. The official reset-cards endpoint currently only carries source fields
 * (`source`, `sourceCode`, `sourceLabel` such as "invitee reward"), and the
 * official web UI always titles every available reset card "full reset".
 * @param {Record<string, any>} row
 * @returns {string}
 */
function cardTypeLabel(row) {
	const containers = [row, row?.metadata, row?.meta, row?.details, row?.payload, row?.card]
		.filter((container) => container !== null && typeof container === "object" && !Array.isArray(container));
	const resolve = (value) => {
		const raw = text(value);
		if (raw.length === 0) return "";
		const normalized = raw.toLowerCase().replace(/[\s-]+/g, "_");
		return RESET_TYPE_LABELS[normalized] ?? raw;
	};
	for (const container of containers) {
		for (const field of RESET_TYPE_FIELDS) {
			const value = container[field];
			if (value !== null && typeof value === "object") {
				const nested = resolve(value.label) || resolve(value.name) || resolve(value.id) || resolve(value.type);
				if (nested.length > 0) return nested;
			} else {
				const resolved = resolve(value);
				if (resolved.length > 0) return resolved;
			}
		}
	}
	return "";
}

/** States that mean a card is over; it must not be offered again. */
const CARD_OVER = new Set(["used", "expired", "revoked", "canceled", "cancelled", "rejected", "failed"]);

/** Refusals the control plane means as final. */
export const FINAL_STATUSES = Object.freeze([400, 401, 402, 403, 404, 409, 422]);

/** Terminal failure states of a reset operation. */
const FAILED_STATES = new Set(["failed", "error", "canceled", "cancelled", "expired", "rejected"]);

/** @param {unknown} value */
const text = (value) => (typeof value === "string" && value.trim().length > 0 ? value.trim() : "");

/**
 * @param {unknown} value
 * @returns {number|null}
 */
function timestamp(value) {
	if (typeof value === "number" && Number.isFinite(value) && value > 0) {
		return value < 1e11 ? value * 1000 : value;
	}
	if (typeof value === "string" && value.length > 0) {
		const parsed = Date.parse(value);
		if (Number.isFinite(parsed)) return parsed;
	}
	return null;
}

/**
 * Normalize one card row; drop a card without an id, one the vendor says is
 * over, or one already expired. Anything else the vendor lists under the
 * "available" tab is offered — an unknown state is the vendor's to define.
 * @param {Record<string, any>} row
 * @param {number} [now]
 * @returns {{ id: string, state: string, label: string, issuedAt: number|null, expiresAt: number|null }|undefined}
 */
function normalizeCard(row, now = Date.now()) {
	if (row === null || typeof row !== "object") return undefined;
	const id = text(row?.id);
	if (id.length === 0) return undefined;
	const state = text(row?.state);
	if (CARD_OVER.has(state.toLowerCase())) return undefined;
	const expiresAt = timestamp(row?.expiresAt);
	if (expiresAt !== null && expiresAt <= now) return undefined;
	return {
		id,
		state,
		label: cardTypeLabel(row) || "完全重置",
		sourceLabel: text(row?.sourceLabel),
		issuedAt: timestamp(row?.issuedAt),
		expiresAt
	};
}

/**
 * Read the account's available reset cards.
 * @param {string} controlKey
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, now?: number, region?: unknown }} [options]
 * @returns {Promise<{ ok: boolean, cards: Array<{ id: string, state: string, label: string, issuedAt: number|null, expiresAt: number|null }>, count: number, firstExpiring: any, error: string|null }>}
 */
export async function fetchResetCards(controlKey, { fetchImpl = fetch, timeoutMs = 20000, now = Date.now(), region = "inter" } = {}) {
	if (typeof controlKey !== "string" || controlKey.length === 0) {
		return { ok: false, cards: [], count: 0, firstExpiring: null, error: "not signed in to an OpenDesign account" };
	}
	try {
		const res = await fetchImpl(`${controlApiOrigin(normalizeRegion(region))}${CARDS_PATH}?limit=100&tab=available`, {
			headers: { accept: "application/json", authorization: `Bearer ${controlKey}`, "user-agent": USER_AGENT },
			signal: AbortSignal.timeout(timeoutMs)
		});
		if (res.status === 401 || res.status === 403) {
			return { ok: false, cards: [], count: 0, firstExpiring: null, error: "OpenDesign refused the account sign-in — sign in again" };
		}
		if (!res.ok) throw new Error(`the reset-card read answered ${res.status}`);
		const body = /** @type {any} */ (await res.json());
		if (!Array.isArray(body?.items)) throw new Error("the reset-card list answered a shape this plugin does not know");
		const cards = body.items
			.map((row) => normalizeCard(row, now))
			.filter((card) => card !== undefined)
			.sort((left, right) => (left.expiresAt ?? Infinity) - (right.expiresAt ?? Infinity));
		return { ok: true, cards, count: cards.length, firstExpiring: cards[0] ?? null, error: null };
	} catch (error) {
		return { ok: false, cards: [], count: 0, firstExpiring: null, error: error instanceof Error ? error.message : String(error) };
	}
}

/**
 * Ask the control plane to spend one card at one workspace with one operation
 * id. Returns the raw HTTP answer; the caller decides what it means.
 * @param {string} controlKey
 * @param {{ cardId: string, workspaceId: string, operationId: string }} input
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, region?: unknown }} [options]
 * @returns {Promise<{ reachable: boolean, status: number, ok: boolean, body: any, error: string|null }>}
 */
export async function postResetCard(controlKey, { cardId, workspaceId, operationId }, { fetchImpl = fetch, timeoutMs = 20000, region = "inter" } = {}) {
	try {
		const res = await fetchImpl(`${controlApiOrigin(normalizeRegion(region))}${CARDS_PATH}/${encodeURIComponent(cardId)}/use`, {
			method: "POST",
			headers: { accept: "application/json", "content-type": "application/json", authorization: `Bearer ${controlKey}`, "user-agent": USER_AGENT },
			body: JSON.stringify({ operationId, workspaceId }),
			signal: AbortSignal.timeout(timeoutMs)
		});
		let body = null;
		try {
			body = await res.json();
		} catch {
			body = null;
		}
		return { reachable: true, status: res.status, ok: res.ok, body, error: res.ok ? null : `the reset was refused (HTTP ${res.status})` };
	} catch (error) {
		// no answer arrived: the spend may or may not have landed — never a "did not spend"
		return { reachable: false, status: 0, ok: false, body: null, error: error instanceof Error ? error.message : String(error) };
	}
}

/**
 * Classify a reset-operation body against the pending spend it should describe.
 * @param {any} body
 * @param {{ cardId: string, operationId: string, workspaceId: string }} pending
 * @returns {"landed"|"failed"|"unknown"}
 */
export function operationOutcome(body, pending) {
	const state = String(body?.state ?? "").toLowerCase();
	const sameOperation = text(body?.operationId) === pending.operationId;
	if (state === "used" && sameOperation && text(body?.cardId) === pending.cardId && text(body?.workspaceId) === pending.workspaceId) {
		return "landed";
	}
	if (FAILED_STATES.has(state) && sameOperation) return "failed";
	return "unknown";
}

/**
 * Read what happened to one pending spend. The body must name this operation,
 * card and workspace to count as "landed", and this operation to count as a
 * terminal failure.
 * @param {string} controlKey
 * @param {{ cardId: string, operationId: string, workspaceId: string }} pending
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number, region?: unknown }} [options]
 * @returns {Promise<{ kind: "landed"|"no-record"|"failed"|"unknown", body?: any, state?: string, error?: string }>}
 */
export async function readResetOperation(controlKey, pending, { fetchImpl = fetch, timeoutMs = 20000, region = "inter" } = {}) {
	try {
		const res = await fetchImpl(`${controlApiOrigin(normalizeRegion(region))}/api/v1/reset-operations/${encodeURIComponent(pending.operationId)}`, {
			headers: { accept: "application/json", authorization: `Bearer ${controlKey}`, "user-agent": USER_AGENT },
			signal: AbortSignal.timeout(timeoutMs)
		});
		if (res.status === 404) return { kind: "no-record" };
		if (!res.ok) return { kind: "unknown" };
		const body = await res.json().catch(() => null);
		const outcome = operationOutcome(body, pending);
		if (outcome === "landed") return { kind: "landed", body };
		if (outcome === "failed") return { kind: "failed", body, state: text(body?.state) };
		return { kind: "unknown", body };
	} catch {
		return { kind: "unknown" };
	}
}

/**
 * Read the pending spend record; `null` when none matches.
 * @param {{ env?: NodeJS.ProcessEnv }} [options]
 * @returns {Promise<{ cardId: string, workspaceId: string, operationId: string, startedAt: number, region: "inter"|"cn" }|null>}
 */
export async function readPendingReset({ env = process.env } = {}) {
	try {
		const raw = await readFile(pendingResetPath(env), "utf8");
		const value = JSON.parse(raw);
		if (value !== null && typeof value === "object"
			&& typeof value.cardId === "string" && value.cardId.length > 0
			&& typeof value.workspaceId === "string" && value.workspaceId.length > 0
			&& typeof value.operationId === "string" && value.operationId.length > 0) {
			return {
				cardId: value.cardId,
				workspaceId: value.workspaceId,
				operationId: value.operationId,
				startedAt: typeof value.startedAt === "number" ? value.startedAt : 0,
				// Pending records without a region belong to the international station.
				region: value.region === "cn" ? "cn" : "inter"
			};
		}
	} catch {
		// no record (or a torn one): treat as no pending spend
	}
	return null;
}

/** @param {NodeJS.ProcessEnv} [env] */
function pendingResetPath(env = process.env) {
	return join(dshHome(env), "dsh-opendesign-connect", "reset-pending.json");
}

/**
 * @param {{ cardId: string, workspaceId: string, operationId: string, startedAt?: number, region?: "inter"|"cn" }} pending
 * @param {{ env?: NodeJS.ProcessEnv }} [options]
 */
export async function savePendingReset(pending, { env = process.env } = {}) {
	const path = pendingResetPath(env);
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, JSON.stringify({ ...pending, region: normalizeRegion(pending.region), startedAt: pending.startedAt ?? Date.now() }), { encoding: "utf8", mode: 0o600, flag: "wx" });
}

/** @param {{ env?: NodeJS.ProcessEnv }} [options] */
export async function clearPendingReset({ env = process.env } = {}) {
	try {
		await unlink(pendingResetPath(env));
	} catch {
		// already gone
	}
}

/** A fresh operation id for a new spend. @returns {string} */
export function newOperationId() {
	return randomUUID();
}
