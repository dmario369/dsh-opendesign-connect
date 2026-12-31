// @ts-check
/**
 * Remove this plugin's top-level override rows from a profile patch text while
 * keeping other rows and comments.
 * @module dsh-opendesign-connect/patch-cleanup
 */

const ROW_START = /^- id:\s*["']?dsh-opendesign-connect["']?\s*(?:#.*)?$/;

/**
 * @param {string} text
 * @returns {string|null} the cleaned patch text, or `null` when no row was removed
 */
export function stripPluginPatchRows(text) {
	const lines = text.split("\n");
	const kept = [];
	let removed = false;
	let skipping = false;
	for (const line of lines) {
		if (skipping) {
			if (/^- /.test(line)) skipping = false;
			else {
				if (/^#/.test(line)) kept.push(line);
				continue;
			}
		}
		if (ROW_START.test(line)) {
			skipping = true;
			removed = true;
			continue;
		}
		kept.push(line);
	}
	if (!removed) return null;
	let next = kept.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "");
	next = !kept.some((line) => /^- /.test(line))
		? `${next.length > 0 ? `${next}\n` : ""}[]\n`
		: `${next}\n`;
	return next;
}
