// @ts-check
/**
 * Request retry policy and image preparation helpers for the OpenDesign adapter.
 * @module dsh-opendesign-connect/adapter-helpers
 */

import { LlmError } from "./compat.js";

const IMAGE_MAX_LONG_EDGE = 2048;
const IMAGE_TARGET_BYTES = 2 * 1024 * 1024;
const IMAGE_REQUEST_BUDGET_BYTES = 20 * 1024 * 1024;

/**
 * Compute the scaled request-image target for one attachment.
 * Emits both `imageTargetBytes`/`maxImageBytes` and legacy `maxBytes`.
 * @param {unknown} _ref
 * @param {number|undefined} width
 * @param {number|undefined} height
 * @param {{ maxLongEdge?: number, maxImageBytes?: number, imageTargetBytes?: number }} [limits]
 */
export function imageRequestTarget(_ref, width, height, { maxLongEdge = IMAGE_MAX_LONG_EDGE, maxImageBytes = IMAGE_TARGET_BYTES, imageTargetBytes = maxImageBytes } = {}) {
	const longEdge = Math.max(width ?? 0, height ?? 0);
	const scale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
	return {
		width: Math.max(Math.round((width ?? 0) * scale), 1),
		height: Math.max(Math.round((height ?? 0) * scale), 1),
		maxImageBytes,
		imageTargetBytes,
		maxBytes: maxImageBytes
	};
}

/**
 * Whether a conversation carries non-offloaded images.
 * @param {ReadonlyArray<import("@deepseek-ai/dsh-llm").ChatMessage>} messages
 */
export function messageHasImages(messages) {
	/** @param {readonly any[]} blocks */
	const visit = (blocks) => {
		for (const block of blocks) {
			if (block.type === "image" && block.offloaded !== true) return true;
			if (block.type === "tool-result" && visit(block.content ?? [])) return true;
		}
		return false;
	};
	for (const message of messages) {
		if (message.role !== "user" && message.role !== "tool") continue;
		if (visit(message.content)) return true;
	}
	return false;
}

/**
 * Read request image versions from the attachment store, enforcing the base64 byte budget.
 * @param {any} options
 * @param {any} attachments
 * @param {boolean} acceptsImages
 * @param {{ targetFn?: (ref: any, width: number|undefined, height: number|undefined) => any, maxRequestBytes?: number }} [opts]
 * @returns {Promise<Map<string, { data: Uint8Array, mediaType: string, width: number, height: number }>>}
 */
export async function prepareImages(options, attachments, acceptsImages, { targetFn = imageRequestTarget, maxRequestBytes = IMAGE_REQUEST_BUDGET_BYTES } = {}) {
	const images = new Map();
	if (!acceptsImages || attachments === undefined || attachments === null) return images;
	/** @type {any[]} */
	const refs = [];
	const collect = (/** @type {readonly any[]} */ content) => {
		for (const block of content) {
			if (block.type === "image" && block.offloaded !== true) {
				if (!refs.some((ref) => ref.attachmentId === block.attachment.attachmentId)) refs.push(block.attachment);
			} else if (block.type === "tool-result") collect(block.content);
		}
	};
	for (const message of options.messages) {
		if (message.role === "user" || message.role === "tool") collect(message.content);
	}
	if (refs.length === 0) return images;
	const versions = await Promise.all(refs.map((ref) => attachments.readImageRequest(ref, targetFn(ref, ref.width, ref.height), options.signal)));
	refs.forEach((ref, index) => {
		const version = versions[index];
		images.set(ref.attachmentId, { data: version.data, mediaType: version.mediaType, width: version.width, height: version.height });
	});
	const versionBytes = (/** @type {{ data: Uint8Array }} */ version) => Math.ceil(version.data.byteLength * 4 / 3);
	const ordered = refs.map((ref) => images.get(ref.attachmentId)).filter((version) => version !== undefined);
	const total = ordered.reduce((sum, version) => sum + versionBytes(version), 0);
	if (total > maxRequestBytes) {
		let remaining = total;
		let offload = 0;
		while (remaining > maxRequestBytes && offload < ordered.length) {
			remaining -= versionBytes(ordered[offload]);
			offload += 1;
		}
		throw new LlmError(
			`request images total ${total} bytes exceeds the ${maxRequestBytes} request budget; offload the ${offload} oldest image(s) and retry`,
			"IMAGE_OFFLOAD_REQUIRED",
			{ offloadImages: offload }
		);
	}
	return images;
}

/**
 * Build the provider retry policy; the harness owns retries for model calls.
 * @param {number|undefined} retries
 * @param {readonly string[]} [extraCodes]
 */
export function buildRetryPolicy(retries, extraCodes = []) {
	return {
		mode: "normal",
		maxRetries: Number.isInteger(retries) && /** @type {number} */ (retries) >= 0 ? Number(retries) : 3,
		retryableCodes: ["EMPTY_RESPONSE", "RATE_LIMIT", "SERVER", "TIMEOUT", "TRANSPORT", "PROVIDER_ERROR", ...extraCodes],
		initialDelayMs: 800,
		maxDelayMs: 15000,
		jitterRatio: 0.1
	};
}
