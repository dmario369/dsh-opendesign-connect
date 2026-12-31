/**
 * Explicit account-quota / billing rejections returned by the gateway while
 * probing a model. These mean the model itself exists but the request cannot
 * be served right now, so the probe must not report it as available.
 */
export const QUOTA_EXHAUSTED_RE = /额度(?:已)?用尽|额度不足|余额不足|quota[^,\n]{0,24}(?:exhausted|exceeded|used up|insufficient)|insufficient (?:quota|balance|credits?)|credit(?:s)?[^,\n]{0,16}(?:exhausted|exceeded|insufficient)/i;

/**
 * Post-process one zero-token probe verdict. The shared probe helper classifies
 * every 4xx except auth/blocked as "available"; quota exhaustion typically
 * arrives as 429 (or 400/402 with a quota message), so override those cases to
 * "unavailable" for the model list.
 * @param {Record<string, any>} result
 * @returns {Record<string, any>}
 */
export function classifyProbeAvailability(result) {
	if (result === null || typeof result !== "object") return result;
	const status = typeof result.status === "number" ? result.status : 0;
	const detail = typeof result.detail === "string" ? result.detail : "";
	if (QUOTA_EXHAUSTED_RE.test(detail) || status === 402 || status === 429) {
		return { ...result, availability: "unavailable" };
	}
	return result;
}
