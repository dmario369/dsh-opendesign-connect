// @ts-check
/**
 * Model descriptor construction for the picker (plain names and raw effort ids).
 */

import { rawEffortName } from "./display.js";

/** Build the resolved model descriptor expected by LlmAdapter.resolveModel. */
export function buildModelInfo({ provider, id, resolved, config }) {
	const defaultEffort = resolved.defaultEffort;
	const reasoning = resolved.reasoning === true && Array.isArray(resolved.efforts)
		? {
			efforts: ["off", ...resolved.efforts].map((effortId) => ({
				id: /** @type {any} */ (String(effortId)),
				name: rawEffortName(effortId)
			})),
			...(typeof defaultEffort === "string" && resolved.efforts.includes(defaultEffort)
				? { defaultEffort: /** @type {any} */ (defaultEffort) }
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
		...(reasoning !== undefined ? { reasoning } : {}),
		...(Array.isArray(resolved.input) ? { inputModalities: /** @type {any} */ (resolved.input) } : {})
	};
}
