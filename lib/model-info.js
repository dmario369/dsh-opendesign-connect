// @ts-check
/**
 * Model descriptor construction for the picker (plain names and raw effort ids).
 */

import { rawEffortName } from "./display.js";

/** Clamp route defaultMaxTokens by model/context caps with a 1024 floor. */
export function requestOutputCap(resolved, config) {
	const desired = config.defaultMaxTokens ?? 32768;
	const ceiling = resolved.maxTokens ?? desired;
	const context = resolved.contextWindow ?? config.defaultContextWindow;
	const bounded = Math.min(desired, ceiling);
	return Math.max(context !== undefined && context > 0 ? Math.min(bounded, context) : bounded, 1024);
}

/** Build the resolved model descriptor expected by LlmAdapter.resolveModel. */
export function buildModelInfo({ provider, id, resolved, config }) {
	const reasoning = resolved.reasoning === true && Array.isArray(resolved.efforts)
		? {
			efforts: ["off", ...resolved.efforts].map((effortId) => ({
				id: /** @type {any} */ (String(effortId)),
				name: rawEffortName(effortId)
			})),
			...(resolved.defaultEffort !== undefined && resolved.efforts.includes(resolved.defaultEffort)
				? { defaultEffort: /** @type {any} */ (resolved.defaultEffort) }
				: resolved.efforts.includes("high") || resolved.efforts.includes("max")
					? { defaultEffort: /** @type {any} */ (resolved.efforts.includes("high") ? "high" : "max") }
				: {})
		}
		: undefined;
	return {
		provider,
		id,
		name: resolved.name ?? id,
		context: {
			contextWindow: resolved.contextWindow ?? config.defaultContextWindow
		},
		defaultMaxTokens: requestOutputCap(resolved, config),
		...(reasoning !== undefined ? { reasoning } : {}),
		...(Array.isArray(resolved.input) ? { inputModalities: /** @type {any} */ (resolved.input) } : {})
	};
}
