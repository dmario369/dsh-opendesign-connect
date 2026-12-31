import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const clientSource = readFileSync(join(root, "lib/client.js"), "utf8");

let loaded;
globalThis.window = { __ModuleLoader__: { load(entry) { loaded = entry; } } };
class ComponentStub { state = { error: null }; static getDerivedStateFromError() { return { error: true }; } }
const reactStub = { Component: ComponentStub, createElement: () => null };
await import("data:text/javascript;base64," + Buffer.from(clientSource).toString("base64"));
const client = loaded.factory((id) => id === "react" ? reactStub : {});
const { orderedModelCandidates, modelSelectionMode, modelSelectionTargetIds } = client.__modelSelection;

const rows = [
	{ id: "z-model", name: "Zeta", enabled: false },
	{ id: "a-model", name: "Alpha", enabled: false },
	{ id: "m-model", name: "Mike", enabled: false },
	{ id: "b-model", name: "Beta", enabled: false },
	{ id: "c-model", name: "Charlie", enabled: false }
];
const checkResults = {
	"z-model": "available",
	"a-model": "unavailable",
	"m-model": "noResponse",
	"b-model": "available",
	"c-model": "unavailable"
};

test("model rows sort by available, no response, unavailable, then alphabetically", () => {
	const ordered = orderedModelCandidates(rows, checkResults, new Set()).map((row) => row.id);
	assert.deepEqual(ordered, ["b-model", "z-model", "m-model", "a-model", "c-model"]);
	assert.deepEqual(orderedModelCandidates(rows, {}, new Set()).map((row) => row.id), rows.map((row) => row.id));
});

test("model summary selection cycles available, all, none", () => {
	assert.equal(modelSelectionMode(rows, checkResults), "available");
	assert.deepEqual(modelSelectionTargetIds(rows, checkResults, "available"), ["z-model", "b-model"]);

	const availableEnabled = rows.map((row) => ({ ...row, enabled: checkResults[row.id] === "available" }));
	assert.equal(modelSelectionMode(availableEnabled, checkResults), "all");
	assert.deepEqual(modelSelectionTargetIds(rows, checkResults, "all"), rows.map((row) => row.id));

	const allEnabled = rows.map((row) => ({ ...row, enabled: true }));
	assert.equal(modelSelectionMode(allEnabled, checkResults), "none");
	assert.deepEqual(modelSelectionTargetIds(rows, checkResults, "none"), []);

	const noneEnabled = rows.map((row) => ({ ...row, enabled: false }));
	assert.equal(modelSelectionMode(noneEnabled, checkResults), "available");
});

test("model selection skips enabling nothing when no models are available", () => {
	const noAvailable = { "z-model": "unavailable", "a-model": "unavailable", "m-model": "noResponse", "b-model": "unavailable", "c-model": "unavailable" };
	assert.equal(modelSelectionMode(rows, noAvailable), "available");
	assert.deepEqual(modelSelectionTargetIds(rows, noAvailable, "available"), []);
});
