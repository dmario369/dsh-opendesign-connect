import assert from "node:assert/strict";
import test from "node:test";

import { stripPluginPatchRows } from "../lib/patch-cleanup.js";

test("removes only this plugin's top-level override row and keeps comments and other rows", () => {
	const before = [
		"# header",
		"- id: other-plugin",
		"  name: other-plugin",
		"  config:",
		"    a: 1",
		"- id: dsh-opendesign-connect",
		"  name: dsh-opendesign-connect",
		"  config:",
		"    providerRoute: opendesign-go",
		"    cnModels:",
		"      - id: m1",
		"        enabled: true",
		"  disabled: false",
		"- id: last-plugin",
		"  name: last-plugin",
		""
	].join("\n");
	const after = stripPluginPatchRows(before);
	assert.equal(after, [
		"# header",
		"- id: other-plugin",
		"  name: other-plugin",
		"  config:",
		"    a: 1",
		"- id: last-plugin",
		"  name: last-plugin",
		""
	].join("\n"));
});

test("leaves the patch valid when the plugin row was the only row", () => {
	const before = "# header\n- id: dsh-opendesign-connect\n  name: dsh-opendesign-connect\n  config:\n    cnEnabled: true\n";
	assert.equal(stripPluginPatchRows(before), "# header\n[]\n");
	assert.equal(stripPluginPatchRows("[]\n"), null);
});

test("preserves comments and handles missing trailing newline", () => {
	const before = "# top\n- id: dsh-opendesign-connect\n  name: dsh-opendesign-connect\n  config:\n    cnEnabled: true\n# bottom";
	assert.equal(stripPluginPatchRows(before), "# top\n# bottom\n[]\n");
});
