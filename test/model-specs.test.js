import assert from "node:assert/strict";
import test from "node:test";

import {
	clearOfficialModelSpecCache,
	fetchOfficialModelLimits,
	officialModelPageUrl,
	parseOfficialModelPage,
	slugCandidatesForModel
} from "../lib/model-specs.js";

const zhPage = (modelId, maxTokens) => `<html><script type="application/ld+json">{"@type":"SoftwareApplication","alternateName":"${modelId}"}</script><div class="spec-kv"><span>最大输出</span><strong>${maxTokens}</strong></div></html>`;
const enPage = (modelId, maxTokens) => `<html><script type="application/ld+json">{"alternateName":"${modelId}"}</script><div class="spec-kv"><span>Max Output</span><strong>${maxTokens}</strong></div></html>`;

function mockFetch(pages) {
	const calls = [];
	const fetchImpl = async (url) => {
		const text = String(url);
		calls.push(text);
		const pathname = new URL(text).pathname;
		const slug = decodeURIComponent(pathname.split("/").filter(Boolean).pop() ?? "");
		const body = pages[slug];
		if (body === undefined) return new Response("missing", { status: 404 });
		return new Response(body, { status: 200, headers: { "content-type": "text/html" } });
	};
	return { fetchImpl, calls };
}

test("slugCandidatesForModel handles dated snapshots and vendor spellings", () => {
	assert.deepEqual(slugCandidatesForModel("deepseek-v4.1-flash-1214"), ["deepseek-v4-1-flash-1214", "deepseek-v4-1-flash"]);
	assert.deepEqual(slugCandidatesForModel("glm-5.3-flashx"), ["glm-5-3-flashx", "glm-5-3-flash-x"]);
	assert.deepEqual(slugCandidatesForModel("hy4-preview"), ["hy4-preview", "hunyuan-h4-preview"]);
	assert.deepEqual(slugCandidatesForModel("mimo-v2.6-flash"), ["mimo-v2-6-flash"]);
	assert.deepEqual(slugCandidatesForModel(""), []);
});

test("parseOfficialModelPage reads the exact spec value in Chinese and English pages", () => {
	assert.deepEqual(parseOfficialModelPage(zhPage("deepseek-v4.1-flash", "393,216")), { modelId: "deepseek-v4.1-flash", maxTokens: 393216 });
	assert.deepEqual(parseOfficialModelPage(enPage("glm-5.4", "943,718")), { modelId: "glm-5.4", maxTokens: 943718 });
	assert.equal(parseOfficialModelPage('<span>最大输出</span><strong></strong>').maxTokens, null);
	assert.equal(parseOfficialModelPage("ordinary page").maxTokens, null);
	const table = '<table><tr><th>max_tokens</th><td>integer</td><td>≤ 65,536</td></tr></table>';
	assert.equal(parseOfficialModelPage(table).maxTokens, 65536);
});

test("fetchOfficialModelLimits falls back from a dated page to its base page", async () => {
	clearOfficialModelSpecCache();
	const pages = {
		"deepseek-v4-1-flash": zhPage("deepseek-v4.1-flash", "393,216"),
		"deepseek-v4-1-flash-1214": undefined,
		"glm-5-3-flash-x": zhPage("glm-5.3-flashx", "131,072"),
		"hunyuan-h4-preview": zhPage("hy4-preview", "65,536"),
		"kimi-k3-2-flash": undefined
	};
	const { fetchImpl, calls } = mockFetch(pages);
	const limits = await fetchOfficialModelLimits({
		modelIds: ["deepseek-v4.1-flash-1214", "glm-5.3-flashx", "hy4-preview", "kimi-k3.2-flash"],
		fetchImpl
	});
	assert.equal(limits.get("deepseek-v4.1-flash-1214"), 393216);
	assert.equal(limits.get("glm-5.3-flashx"), 131072);
	assert.equal(limits.get("hy4-preview"), 65536);
	assert.equal(limits.has("kimi-k3.2-flash"), false);
	assert.ok(calls.some((url) => url === officialModelPageUrl("deepseek-v4-1-flash-1214")));
	assert.ok(calls.some((url) => url === officialModelPageUrl("deepseek-v4-1-flash")));
	const before = calls.length;
	const cached = await fetchOfficialModelLimits({ modelIds: ["glm-5.3-flashx"], fetchImpl });
	assert.equal(cached.get("glm-5.3-flashx"), 131072);
	assert.equal(calls.length, before);
});

test("fetchOfficialModelLimits tolerates missing pages and network failures", async () => {
	clearOfficialModelSpecCache();
	const fetchImpl = async (url) => {
		if (String(url).includes("deepseek-v4-1-flash-1214")) throw new Error("network down");
		return new Response("missing", { status: 404 });
	};
	const limits = await fetchOfficialModelLimits({ modelIds: ["deepseek-v4.1-flash-1214", "unknown-model"], fetchImpl });
	assert.equal(limits.size, 0);
	assert.equal((await fetchOfficialModelLimits({ modelIds: [], fetchImpl })).size, 0);
});
