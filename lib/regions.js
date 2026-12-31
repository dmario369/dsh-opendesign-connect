// @ts-check
/**
 * OpenDesign deployment regions. Each region has its own control plane,
 * gateway default, credential slots and public model catalog.
 *
 * @module dsh-opendesign-connect/regions
 */

/** @typedef {"inter"|"cn"} RegionId */

/** @type {readonly RegionId[]} */
export const REGION_IDS = Object.freeze(["inter", "cn"]);

/** @type {RegionId} */
const DEFAULT_REGION = "inter";

const REGIONS = Object.freeze({
	inter: Object.freeze({
		id: "inter",
		controlApiOrigin: "https://amr-api.open-design.ai",
		defaultBaseURL: "https://amr-link.open-design.ai/v1"
	}),
	cn: Object.freeze({
		id: "cn",
		controlApiOrigin: "https://api.opendesign.cn",
		defaultBaseURL: "https://api.opendesign.cn/v1"
	})
});

/** @param {unknown} value @returns {RegionId} */
export function normalizeRegion(value) {
	return value === "cn" ? "cn" : DEFAULT_REGION;
}

/**
 * Parse an exact region id; any other value yields `null`.
 * @param {unknown} value
 * @returns {RegionId|null}
 */
export function parseRegion(value) {
	return value === "cn" || value === "inter" ? value : null;
}

/** @param {unknown} value */
function regionSettings(value) {
	return REGIONS[normalizeRegion(value)];
}

/** @param {unknown} value */
export function controlApiOrigin(value) {
	return regionSettings(value).controlApiOrigin;
}

/** @param {unknown} value */
export function defaultBaseURL(value) {
	return regionSettings(value).defaultBaseURL;
}

/** @param {unknown} value */
export function controlKeyRef(value) {
	return normalizeRegion(value) === "cn" ? "OPENDESIGN_GO_CN_CONTROL_KEY" : "OPENDESIGN_GO_CONTROL_KEY";
}

/**
 * The runtime key ref is distinct per region so a CN login never overwrites an
 * international token. The GO_* names keep this plugin's credentials in their own
 * namespace, isolated from other integrations.
 * @param {unknown} region
 * @param {string} [interRef]
 */
export function runtimeKeyRef(region, interRef = "OPENDESIGN_GO_RUNTIME_KEY") {
	return normalizeRegion(region) === "cn" ? "OPENDESIGN_GO_CN_RUNTIME_KEY" : interRef;
}
