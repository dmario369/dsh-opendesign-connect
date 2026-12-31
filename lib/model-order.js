// @ts-check
/**
 * Per-station model display order remembered between visits.
 * Stored as a small local file; never sent anywhere.
 * @module dsh-opendesign-connect/model-order
 */

import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { parseRegion } from "./regions.js";
import { dshHome } from "./usage.js";

/**
 * @param {unknown} region
 * @returns {"cn"|"inter"}
 */
function checkedRegion(region) {
	const parsed = parseRegion(region);
	if (parsed === null) throw new Error("region must be one of cn, inter");
	return parsed;
}

/**
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string}
 */
export function modelOrderPath(env = process.env) {
	return join(dshHome(env), "dsh-opendesign-connect", "model-order.json");
}

/**
 * Put ids in their remembered order, appending unseen ids in their original order.
 * @param {ReadonlyArray<string>} ids
 * @param {ReadonlyArray<string>} [order]
 * @returns {string[]}
 */
export function orderModelIds(ids, order) {
	if (!Array.isArray(order) || order.length === 0) return [...ids];
	const saved = new Map();
	for (let index = 0; index < order.length; index += 1) {
		const id = order[index];
		if (typeof id === "string" && id.length > 0 && !saved.has(id)) saved.set(id, index);
	}
	return ids
		.map((id, index) => ({ id, index }))
		.sort((left, right) => {
			const leftRank = saved.get(left.id);
			const rightRank = saved.get(right.id);
			if (leftRank !== undefined && rightRank !== undefined) return leftRank - rightRank;
			if (leftRank !== undefined) return -1;
			if (rightRank !== undefined) return 1;
			return left.index - right.index;
		})
		.map((item) => item.id);
}

/**
 * @param {unknown} region
 * @param {{ env?: NodeJS.ProcessEnv }} [options]
 * @returns {Promise<string[]>}
 */
export async function readModelOrder(region, { env = process.env } = {}) {
	const key = checkedRegion(region);
	try {
		const parsed = JSON.parse(await readFile(modelOrderPath(env), "utf8"));
		const list = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? parsed[key] : undefined;
		if (!Array.isArray(list)) return [];
		return list.filter((id) => typeof id === "string" && id.length > 0);
	} catch {
		return [];
	}
}

/**
 * @param {unknown} region
 * @param {ReadonlyArray<unknown>} order
 * @param {{ env?: NodeJS.ProcessEnv }} [options]
 * @returns {Promise<string[]>}
 */
export async function saveModelOrder(region, order, { env = process.env } = {}) {
	const key = checkedRegion(region);
	const path = modelOrderPath(env);
	let data = {};
	try {
		const parsed = JSON.parse(await readFile(path, "utf8"));
		if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) data = parsed;
	} catch {
		// missing or unreadable: start a fresh record
	}
	const saved = [...new Set(order.filter((id) => typeof id === "string" && id.length > 0))];
	data[key] = saved;
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, `${JSON.stringify(data)}\n`, { encoding: "utf8", mode: 0o600 });
	return saved;
}

/** @param {{ env?: NodeJS.ProcessEnv }} [options] */
export async function clearModelOrder({ env = process.env } = {}) {
	try {
		await unlink(modelOrderPath(env));
	} catch {
		// already gone
	}
}
