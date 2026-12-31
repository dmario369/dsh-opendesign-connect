// @ts-check
/**
 * The wire layer, delegated to `@yumusb/dsh-plugin-kit/pi-wire`.
 * @module dsh-opendesign-connect/pi-wire
 */

import {
	streamVia,
	toPiContext as kitToPiContext,
	toPiModel as kitToPiModel
} from "@yumusb/dsh-plugin-kit/pi-wire";

export { streamVia };

/**
 * Build the model descriptor using OpenDesign's 1 MiB default context window.
 * @param {{ id: string, resolved: any, baseURL: string, provider: string, defaultContextWindow?: number }} input
 */
export function toPiModel({ id, resolved, baseURL, provider, defaultContextWindow = 1048576 }) {
	return kitToPiModel({ id, resolved, baseURL, provider, defaultContextWindow });
}

/**
 * Convert the DSH conversation into the wire context using this plugin's default provider id.
 * @param {{ options: any, images: any, api?: string, provider?: string }} input
 */
export function toPiContext({ options, images, api, provider = "dsh-opendesign-connect" }) {
	return kitToPiContext({ options, images, api, provider });
}
