import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { clearModelOrder, modelOrderPath, orderModelIds, readModelOrder, saveModelOrder } from "../lib/model-order.js";

test("orderModelIds applies remembered order and appends unseen ids", () => {
	const ids = ["a", "b", "c", "d"];
	assert.deepEqual(orderModelIds(ids, ["c", "a"]), ["c", "a", "b", "d"]);
	assert.deepEqual(orderModelIds(ids, ["d", "b", "a", "c"]), ["d", "b", "a", "c"]);
	assert.deepEqual(orderModelIds(ids, ["missing", "c"]), ["c", "a", "b", "d"]);
	assert.deepEqual(orderModelIds(ids, []), ids);
	assert.deepEqual(ids, ["a", "b", "c", "d"]);
});

test("model order is stored per station and cleared explicitly", async () => {
	const home = mkdtempSync(join(tmpdir(), "odgo-model-order-"));
	const env = { DSH_HOME: home };
	try {
		assert.deepEqual(await readModelOrder("cn", { env }), []);
		await saveModelOrder("cn", ["z", "a", "z", "", 7], { env });
		assert.deepEqual(await readModelOrder("cn", { env }), ["z", "a"]);
		assert.deepEqual(await readModelOrder("inter", { env }), []);
		await saveModelOrder("inter", ["m", "b"], { env });
		assert.deepEqual(await readModelOrder("inter", { env }), ["m", "b"]);
		assert.deepEqual(await readModelOrder("cn", { env }), ["z", "a"]);
		const raw = JSON.parse(readFileSync(modelOrderPath(env), "utf8"));
		assert.deepEqual(raw, { cn: ["z", "a"], inter: ["m", "b"] });
		await clearModelOrder({ env });
		assert.equal(existsSync(modelOrderPath(env)), false);
		assert.deepEqual(await readModelOrder("cn", { env }), []);
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});

test("corrupt model order files degrade to an empty order", async () => {
	const home = mkdtempSync(join(tmpdir(), "odgo-model-order-bad-"));
	const env = { DSH_HOME: home };
	try {
		await saveModelOrder("cn", ["a"], { env });
		const path = modelOrderPath(env);
		const { writeFileSync } = await import("node:fs");
		writeFileSync(path, "{broken", "utf8");
		assert.deepEqual(await readModelOrder("cn", { env }), []);
		await saveModelOrder("cn", ["b"], { env });
		assert.deepEqual(await readModelOrder("cn", { env }), ["b"]);
		await assert.rejects(() => saveModelOrder("global", ["a"], { env }), /region must be one of cn, inter/);
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});
