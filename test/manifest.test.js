import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(join(root, file), "utf8");
const manifest = JSON.parse(read("package.json"));

test("manifest describes the independent dsh-opendesign-connect bundle", () => {
	assert.equal(manifest.name, "dsh-opendesign-connect");
	assert.equal(manifest.version, "0.1.2");
	assert.equal(manifest.license, "MIT");
	assert.equal(manifest.repository.url, "git+https://github.com/dmario369/dsh-opendesign-connect.git");
	assert.equal(manifest.dependencies, undefined);
	assert.equal(manifest.peerDependencies["@earendil-works/pi-ai"], ">=1.11.0 <2.0.0");
	assert.equal(manifest.type, "module");
	assert.equal(manifest.main, "lib/index.js");
	assert.equal(manifest.exports["."], "./lib/index.js");
	assert.equal(manifest.exports["./client"], "./lib/client.js");
	assert.equal(manifest.exports["./icon"], "./assets/opendesign-connect.svg");
	assert.equal(manifest.exports["./locale/*.json"], "./locale/*.json");
	assert.equal(manifest.icon, "assets/opendesign-connect.svg");
	assert.equal(manifest.dsh.bundle.patch, "./cordis.patch.yml");
	assert.equal(manifest.dsh.client.platform, "web");
});

test("logo is a self-contained letter-free OpenDesign aperture with an infinity bridge", () => {
	const icon = read("assets/opendesign-connect.svg");
	assert.match(icon, /<svg[^>]*width="64"[^>]*height="64"[^>]*viewBox="0 0 64 64"[^>]*aria-label="OpenDesign Connect"/);
	assert.match(icon, /<title>OpenDesign Connect<\/title>/);
	assert.match(icon, /<linearGradient id="c2-bg"/);
	assert.match(icon, /<rect x="2" y="2" width="60" height="60" rx="16" fill="url\(#c2-bg\)"\/>/);
	assert.match(icon, /M257\.845 0C400\.249 0 515\.691 115\.441 515\.691 257\.845/);
	assert.match(icon, /fill="#2C333D" fill-rule="evenodd"/);
	assert.match(icon, /<linearGradient id="c2-inf"/);
	assert.match(icon, /stroke="url\(#c2-inf\)" stroke-width="36"/);
	assert.doesNotMatch(icon, /<text\b|<tspan\b|<image\b|<style\b|<script\b|foreignObject|href=/, "logo must be self-contained and letter-free");
	assert.ok(Buffer.byteLength(icon) <= 256 * 1024, "icon must stay under the plugin icon size limit");
});

test("all manifest-listed runtime and display files exist", () => {
	for (const file of [
		manifest.main,
		manifest.exports["./client"],
		manifest.exports["./icon"],
		manifest.exports["./locale/*.json"].replace("*", "en"),
		manifest.exports["./locale/*.json"].replace("*", "zh"),
		"locale/en.json",
		"locale/zh.json",
		"docs/DETAIL.md",
		"docs/DETAIL.zh.md",
		"cordis.patch.yml",
		"NOTICE"
	]) {
		assert.ok(existsSync(join(root, file)), `${file} must exist`);
	}
});

test("bundle patch inserts dsh-opendesign-connect only", () => {
	const patch = read("cordis.patch.yml");
	assert.match(patch, /-\s*insert:\s*\n\s*-\s*id:\s*dsh-opendesign-connect\s*\n\s*name:\s*dsh-opendesign-connect/);
});

test("host, client, config and locale metadata use OpenDesign Connect identities", () => {
	const index = read("lib/index.js");
	const client = read("lib/client.js");
	const config = read("lib/config-schema.js");
	const regions = read("lib/regions.js");
	const zh = JSON.parse(read("locale/zh.json"));
	const en = JSON.parse(read("locale/en.json"));

	assert.match(index, /export const name = "dsh-opendesign-connect"/);
	assert.match(index, /export const namespace = "dsh-opendesign-connect"/);
	assert.match(index, /path: "\/dsh-opendesign-connect\/models-info"/);
	assert.match(index, /path: "\/dsh-opendesign-connect\/login\/start"/);
	assert.match(index, /routePath: "\/dsh-opendesign-connect\/client\.js"/);
	assert.match(index, /name: "opendesign-connect-refresh"/);
	assert.match(index, /name: "opendesign-connect-usage"/);
	assert.match(index, /id: "dsh-opendesign-connect"/);
	assert.match(client, /id: "dsh-opendesign-connect"/);
	assert.match(client, /const NS = "dsh-opendesign-connect"/);
	assert.match(client, /info: "\/dsh-opendesign-connect\/models-info"/);
	assert.match(client, /const titleText = "OpenDesign" \+ regionLabel;/);
	assert.match(client, /"sw\.rail": "OpenDesign Connect 用量"/);
	assert.match(client, /"sw\.rail": "OpenDesign Connect usage"/);
	assert.match(client, /label: "OpenDesign Connect"/);
	assert.match(config, /providerRoute: "opendesign-go"/);
	assert.match(config, /apiKeyEnv: "OPENDESIGN_GO_RUNTIME_KEY"/);
	assert.match(config, /vendor: "dsh-opendesign-connect"/);
	assert.match(regions, /OPENDESIGN_GO_CONTROL_KEY/);
	assert.match(regions, /OPENDESIGN_GO_CN_CONTROL_KEY/);
	assert.match(regions, /OPENDESIGN_GO_RUNTIME_KEY/);
	assert.match(regions, /OPENDESIGN_GO_CN_RUNTIME_KEY/);
	assert.equal(zh.meta.title, "OpenDesign Connect");
	assert.equal(en.meta.title, "OpenDesign Connect");
	assert.equal(zh.meta.detail, "docs/DETAIL.zh.md");
	assert.equal(en.meta.detail, "docs/DETAIL.md");
});

test("adapter uses the plugin model-info builder", () => {
	const adapter = read("lib/adapter.js");
	assert.match(adapter, /from "\.\/model-info\.js"/);
});
test("plugin has no telemetry and keeps state on the local computer", () => {
	const libFiles = ["adapter.js", "adapter-helpers.js", "auth.js", "catalog.js", "client.js", "compat.js", "config-schema.js", "display.js", "host-helpers.js", "index.js", "model-info.js", "model-order.js", "model-specs.js", "patch-cleanup.js", "pi-wire.js", "probe.js", "regions.js", "reset-cards.js", "schema-builder.js", "types.js", "usage.js"];
	for (const file of libFiles) {
		const source = read(`lib/${file}`);
		assert.doesNotMatch(source, /\b(?:telemetry|analytics|sendBeacon|localStorage|sessionStorage|indexedDB)\b|document\.cookie/i, `${file} must not collect telemetry or persist browser data`);
	}
	const urls = libFiles.flatMap((file) => [...read(`lib/${file}`).matchAll(/https?:\/\/[^\s"'\`)]+/g)].map((match) => new URL(match[0]).hostname));
	const allowed = new Set(["api.opendesign.cn", "amr-api.open-design.ai", "amr-link.open-design.ai", "open-design.ai", "go.opendesign.cn", "127.0.0.1"]);
	for (const host of urls) assert.ok(allowed.has(host), `unexpected outbound host: ${host}`);
	assert.match(read("lib/index.js"), /credentials\.set\(/);
	assert.match(read("lib/reset-cards.js"), /pendingResetPath\(/);
	assert.match(read("README.md"), /### 重要声明\s+本插件不会收集任何用户数据，请放心使用。/);
	const readme = read("README.md");
	assert.match(readme, /### 核心能力\s+> 插件细节见 \[docs\/DETAIL\.zh\.md\]\(docs\/DETAIL\.zh\.md\)/);
	assert.match(readme, /### Key Features\s+> Plugin details: \[docs\/DETAIL\.md\]\(docs\/DETAIL\.md\)/);
});

test("uninstalling the plugin clears OpenDesign credentials and local privacy data", () => {
	const index = read("lib/index.js");
	assert.match(index, /ctx\.on\("plugin-manager\/operation", \(operation\) => \{/);
	assert.match(index, /operation\.phase !== "started" \|\| operation\.reason !== "remove"/);
	assert.match(index, /const cleanupLocalUserData = async \(\) => \{/);
	for (const ref of ["OPENDESIGN_GO_CONTROL_KEY", "OPENDESIGN_GO_CN_CONTROL_KEY", "OPENDESIGN_GO_RUNTIME_KEY", "OPENDESIGN_GO_CN_RUNTIME_KEY"]) {
		assert.ok(index.includes(`"${ref}"`), `cleanup should reference ${ref}`);
	}
	assert.match(index, /clearCredentialRef\(ref\)\.catch\(\(\) => undefined\)/);
	assert.match(index, /await clearPendingReset\(\)/);
	assert.match(index, /await clearModelOrder\(\)/);
	assert.match(index, /import \{ clearModelOrder, orderModelIds, readModelOrder, saveModelOrder \} from "\.\/model-order\.js";/);
	assert.match(index, /import \{ stripPluginPatchRows \} from "\.\/patch-cleanup\.js";/);
	assert.match(index, /const clearPluginConfig = \(\) => \{/);
	assert.match(index, /const text = stripPluginPatchRows\(readFileSync\(patchPath, "utf8"\)\);/);
	assert.match(index, /writeFileSync\(patchPath, text, "utf8"\);/);
	assert.match(index, /const profileDir = process\.env\.DSH_PROFILE_DIR;/);
	assert.match(index, /Object\.prototype\.hasOwnProperty\.call\(deps, "dsh-opendesign-connect"\)/);
});

test("plugin imports use only local modules, Node builtins and declared host packages", () => {
	const libDir = join(root, "lib");
	const allowedPackages = new Set(["@deepseek-ai/dsh-llm", "@deepseek-ai/dsh-credentials", "@deepseek-ai/dsh-launch-environment", "@deepseek-ai/cordis"]);
	for (const file of readdirSync(libDir).filter((name) => name.endsWith(".js"))) {
		const source = read(`lib/${file}`);
		const specifiers = [...source.matchAll(/(?:\bfrom\s*|\bimport\()\s*"([^"]+)"/g)].map((match) => match[1]);
		for (const specifier of specifiers) {
			const ok = specifier.startsWith("./") || specifier.startsWith("../") || specifier.startsWith("node:")
				|| allowedPackages.has(specifier)
				|| specifier === "@earendil-works/pi-ai" || specifier.startsWith("@earendil-works/pi-ai/");
			assert.ok(ok, `${file} imports from unexpected specifier ${specifier}`);
		}
	}
});

test("internal user-agent versions match package version 0.1.2", () => {
	for (const file of ["lib/auth.js", "lib/usage.js", "lib/reset-cards.js", "lib/model-specs.js"]) {
		const source = read(file);
		assert.match(source, /dsh-opendesign-connect\/0\.1\.2/, `${file} should advertise version 0.1.2`);
		assert.doesNotMatch(source, /dsh-opendesign-connect\/(?!0\.1\.2\b)\d+\.\d+\.\d+/, `${file} should not contain another version`);
	}
});

test("models toolbar provides search and Refresh models", () => {
	const client = read("lib/client.js");
	assert.match(client, /"api\.messages": "Messages"/);
	assert.match(client, /"btn\.refreshModels": "刷新模型"/);
	assert.match(client, /"btn\.editEfforts": "编辑推理等级"/);
	assert.match(client, /"models\.toggle": "启用或停用模型"/);
	assert.match(client, /"models\.effortPanel": "推理等级"/);
	assert.match(client, /"models\.none": "还没有可用模型：在上方「账号」完成登录后点「刷新模型」。"/);
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const usageStart = client.indexOf("function StationUsagePanel(props) {", modelsStart);
	const models = client.slice(modelsStart, usageStart);
	const topStart = models.indexOf('key: "actions", className: "odg-model-actions"');
	const topEnd = models.indexOf("if (info === null || loading)", topStart);
	assert.ok(topStart > 0 && topEnd > topStart, "models action row should exist");
	const topBlock = models.slice(topStart, topEnd);
	const search = topBlock.indexOf('key: "search"');
	const fetch = topBlock.indexOf('key: "fetch"');
	assert.ok(search > -1 && fetch > search, "toolbar order should be Search -> Refresh models");
	assert.match(topBlock, /key: "fetch"[\s\S]{0,120}className: "odg-btn"/);
	assert.match(client, /\.odg-model-actions\{display:grid;grid-template-columns:minmax\(0,1fr\) max-content;align-items:center;gap:8px;min-width:0\}/);
	assert.match(client, /\.odg-model-search\{width:100%;min-width:0;max-width:none\}/);
	assert.match(client, /\.odg-model-buttons\{grid-column:2;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:nowrap;min-width:0\}/);
});
test("stations are disabled by default and enabled individually with per-station config flags", () => {
	const schema = read("lib/config-schema.js");
	const index = read("lib/index.js");
	const client = read("lib/client.js");
	assert.match(schema, /cnEnabled: false,\s*interEnabled: false,/);
	assert.match(schema, /cnEnabled: "boolean",\s*interEnabled: "boolean",/);
	assert.match(index, /const regionEnabled = \(config, region\) => region === "cn" \? config\.cnEnabled === true : config\.interEnabled === true;/);
	assert.match(index, /enabled: regionEnabled\(config, region\)/);
	assert.match(index, /cnEnabled: config\.cnEnabled === true,\s*interEnabled: config\.interEnabled === true,/);
	assert.match(index, /cnEnabled: next\.cnEnabled === true,\s*interEnabled: next\.interEnabled === true,/);
	assert.match(client, /value === "cn" \? config\.cnEnabled === true : config\.interEnabled === true/);
	assert.match(index, /const stationRegion = body\.stationRegion === "cn" \|\| body\.stationRegion === "inter" \? body\.stationRegion : null;/);
	assert.match(index, /patch\[stationRegion === "cn" \? "cnEnabled" : "interEnabled"\] = body\.enabled;/);
	assert.match(index, /const preferred = cnOn && !interOn \? "cn" : interOn && !cnOn \? "inter" : null;/);
	assert.match(index, /if \(preferred !== null && regionOf\(next\) !== preferred\)/);
});

test("station badges have no station prefix and disabled stations are omitted outside Account", () => {
	const client = read("lib/client.js");
	assert.match(client, /"status\.disabledAccount": "未启用"/);
	assert.doesNotMatch(client, /status\.disabledSection|请先登启用/);
	assert.doesNotMatch(client, /status\.badgeJoin/);
	assert.match(client, /function stationBadgeText\(t, region, text\) \{\s*return text;\s*\}/);
	assert.match(client, /function stationAccountBadge\(t, region, status\) \{[\s\S]{0,320}status\.enabled !== true[\s\S]{0,220}disabledAccount[\s\S]{0,320}key\.configured[\s\S]{0,260}key\.unavailable[\s\S]{0,260}key\.notLoggedIn/);
	assert.doesNotMatch(client, /stationSectionBadge/);
	assert.match(client, /const connectionSection = h\("div", \{ key: "connection", className: "odg-section" \}, \[[\s\S]{0,520}\.\.\.SIDEBAR_REGIONS\.filter\(\(value\) => regionStatusOf\(value\)\.enabled\)\.map/);
	assert.match(client, /const modelsSection = h\("div", \{ key: "models", className: "odg-section" \}, \[[\s\S]{0,520}\.\.\.SIDEBAR_REGIONS\.filter\(\(value\) => regionStatusOf\(value\)\.enabled\)\.map/);
	assert.match(client, /const usageSection = h\("div", \{ key: "usage", className: "odg-section" \}, \[[\s\S]{0,1500}\.\.\.SIDEBAR_REGIONS\.filter\(\(value\) => regionStatusOf\(value\)\.enabled\)\.map/);
});

test("all sections render China first and International second with station-level headings and badges", () => {
	const client = read("lib/client.js");
	assert.match(client, /const render = \(props\) => h\(CardErrorBoundary, null, h\(DualStationCard, \{ \.\.\.\(props \|\| \{\}\), t: typeof props\?\.t === "function" \? props\.t : t \}\)\);/);
	assert.match(client, /function DualStationCard\(props\) \{/);
	assert.match(client, /const accountSection = h\("div", \{ key: "account", className: "odg-section odg-section-first" \}, \[\s*sectionTitle\("title", "login\.title"\),/);
	assert.match(client, /"aria-checked": rowEnabled,[\s\S]{0,260}onClick: \(\) => \{ void toggleStation\(value, !rowEnabled\); \}/);
	assert.match(client, /const badge = config === null\s*\? \{ text: t\("loading"\), className: "odg-badge" \}\s*: stationAccountBadge\(t, value, status\);/);
	assert.match(client, /const connectionSection = h\("div", \{ key: "connection", className: "odg-section" \}, \[[\s\S]{0,520}\.\.\.SIDEBAR_REGIONS\.filter\(\(value\) => regionStatusOf\(value\)\.enabled\)\.map\(\(value\) => \{[\s\S]{0,260}h\(StationConnectionPanel/);
	assert.match(client, /const modelsSection = h\("div", \{ key: "models", className: "odg-section" \}, \[[\s\S]{0,520}\.\.\.SIDEBAR_REGIONS\.filter\(\(value\) => regionStatusOf\(value\)\.enabled\)\.map\(\(value\) => \{[\s\S]{0,260}h\(StationModelsPanel/);
	assert.match(client, /const usageSection = h\("div", \{ key: "usage", className: "odg-section" \}, \[[\s\S]{0,1500}\.\.\.SIDEBAR_REGIONS\.filter\(\(value\) => regionStatusOf\(value\)\.enabled\)\.map\(\(value\) => \{[\s\S]{0,260}h\(StationUsagePanel/);
	assert.match(client, /function StationHead\(props\) \{[\s\S]{0,500}props\.right !== undefined[\s\S]{0,1800}className: "odg-station-name"/);
	assert.match(client, /\.odg-station-head\{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0\}/);
	assert.match(client, /\.odg-station-name\{[^}]*font-weight:600\}/);
	assert.match(client, /\.odg-station-block\{display:flex;flex-direction:column;gap:8px;min-width:0;padding:10px 12px;border-radius:8px;background:color-mix\(in srgb,var\(--dsw-alias-interactive-bg-hover\) 50%,transparent\)\}/);
	assert.doesNotMatch(client, /\.odg-station-block\+\.odg-station-block\{/);
});

test("connection panel places the station badge on the station heading row and saves per station", () => {
	const client = read("lib/client.js");
	const start = client.indexOf("function StationConnectionPanel(props) {");
	const end = client.indexOf("function StationModelsPanel(props) {", start);
	assert.ok(start > 0 && end > start, "connection panel should exist");
	const panel = client.slice(start, end);
	assert.match(panel, /const children = \[h\(StationHead, \{ key: "head", t, region, badge, message: props\.message \}\)\];/);
	assert.match(panel, /if \(config !== null && enabled && signedIn\) \{/);
	assert.match(panel, /className: "odg-connection-grid"/);
	assert.match(panel, /id: "odg-base-" \+ region/);
	assert.match(panel, /id: "odg-api-" \+ region/);
	assert.match(panel, /body: JSON\.stringify\(\{ stationRegion: region, baseURL: String\(baseURL \|\| ""\)\.trim\(\), defaultApi \}\)/);
	assert.match(panel, /body: JSON\.stringify\(\{ region, baseURL: String\(baseURL \|\| ""\)\.trim\(\) \}\)/);
	assert.match(panel, /disabled: testing \|\| !ready \|\| String\(baseURL \|\| ""\)\.trim\(\)\.length === 0/);
});

test("connection panel runs one automatic connection test per station when entering the plugin page", () => {
	const client = read("lib/client.js");
	const start = client.indexOf("function StationConnectionPanel(props) {");
	const end = client.indexOf("function StationModelsPanel(props) {", start);
	assert.ok(start > 0 && end > start, "connection panel should exist");
	const panel = client.slice(start, end);
	assert.match(panel, /const configLoaded = config !== null;/);
	assert.match(panel, /const entryTestRef = react\.useRef\(false\);/);
	assert.match(panel, /if \(!ready \|\| !configLoaded \|\| baseURL !== effectBaseURL\) return undefined;/);
	assert.match(panel, /if \(entryTestRef\.current\) return undefined;\s*entryTestRef\.current = true;\s*let completed = false;\s*void runTest\(\)\.then\(\(\) => \{\s*completed = true;\s*\}\);/);
	assert.match(panel, /if \(!completed\) entryTestRef\.current = false;/);
});

test("model and usage panels load and mutate data per station", () => {
	const client = read("lib/client.js");
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const usageStart = client.indexOf("function StationUsagePanel(props) {");
	const cardStart = client.indexOf("function DualStationCard(props) {");
	assert.ok(modelsStart > 0 && usageStart > modelsStart && cardStart > usageStart);
	const models = client.slice(modelsStart, usageStart);
	const usage = client.slice(usageStart, cardStart);
	assert.match(models, /requestJson\(API\.info \+ "\?region=" \+ encodeURIComponent\(region\)\)/);
	assert.match(models, /runModelWrite\(API\.toggleModel, \{\s*id: row\.id,\s*enabled: enabledValue,\s*region,\s*\.\.\.\(selectedEfforts !== undefined \? \{ selectedEfforts \} : \{\}\),\s*defaultEffort\s*\}\)/);
	assert.match(models, /runModelWrite\(API\.updateModels, payload\)/);
	assert.match(models, /const \[checkResults, setCheckResults\] = react\.useState\(\{\}\);/);
	assert.match(models, /requestJson\(API\.check, \{[\s\S]{0,200}body: JSON\.stringify\(\{ region \}\)/);
	assert.match(models, /className: "odg-station-block", "data-region": region/);
	assert.match(usage, /requestJson\(API\.usage \+ "\?region=" \+ encodeURIComponent\(region\)/);
	assert.match(usage, /requestJson\(API\.resetCards \+ "\?region=" \+ encodeURIComponent\(region\)/);
	assert.match(usage, /body: JSON\.stringify\(\{ cardId, region \}\)/);
	assert.match(usage, /usageRefreshListeners\.add\(onRefresh\)/);
});

test("host model routes, connection tests and sidebar usage are station-aware", () => {
	const index = read("lib/index.js");
	const client = read("lib/client.js");
	assert.match(index, /const regionCatalogCache = new Map\(\);/);
	assert.match(index, /const loadRegionCatalog = async \(config, region, \{ force = false \} = \{\}\) => \{/);
	assert.match(index, /const modelsInfoPayloadForRegion = async \(config, region, entry\) => \{/);
	assert.match(index, /cnBaseURL: config\.cnBaseURL,\s*interBaseURL: config\.interBaseURL,/);
	assert.match(index, /cnBaseURL: next\.cnBaseURL,\s*interBaseURL: next\.interBaseURL,/);
	assert.match(index, /const requested = url\.searchParams\.get\("region"\);[\s\S]{0,260}const parsedRegion = parseRegion\(requested\);[\s\S]{0,160}if \(requested !== null && parsedRegion === null\)/);
	assert.match(index, /const region = parsedRegion \?\? regionOf\(config\);/);
	assert.ok((index.match(/const region = regionInputOf\(body\?\.region, regionOf\(config\)\);/g) || []).length >= 4, "model and test routes should accept a region");
	assert.match(index, /region = regionInputOf\(body\?\.region, regionOf\(config\)\);/);
	assert.match(index, /const key = await requireCredential\(ctx, runtimeKeyRef\(region, config\.apiKeyEnv\)\);/);
	assert.match(index, /baseURL: regionBaseURL\(config, region\)/);
	assert.match(index, /const enabled = regionEnabled\(config, region\);/);
	assert.match(index, /const regionShowUsage = \(config, region\) => region === "cn" \? config\.cnShowUsage !== false : config\.interShowUsage !== false;/);
	assert.match(index, /res\.end\(JSON\.stringify\(\{ ok: true, source: "account", region, signedIn, enabled, showUsage: regionShowUsage\(config, region\), quota \}\)\);/);
	assert.match(client, /if \(json\.enabled === false \|\| json\.signedIn === false \|\| json\.showUsage === false\)/);
	assert.match(client, /sections\[region\]\.data\.region === region && sections\[region\]\.data\.enabled !== false && sections\[region\]\.data\.signedIn === true && sections\[region\]\.data\.showUsage !== false/);
	assert.match(client, /const fallbackBase = region === "cn" \? "https:\/\/api\.opendesign\.cn\/v1" : "https:\/\/amr-link\.open-design\.ai\/v1";/);
});

test("invalid region parameters are rejected and mismatched responses never cross stations", () => {
	const index = read("lib/index.js");
	const client = read("lib/client.js");
	const regions = read("lib/regions.js");
	assert.match(regions, /export function parseRegion\(value\) \{\s*return value === "cn" \|\| value === "inter" \? value : null;\s*\}/);
	assert.match(index, /const regionInputOf = \(value, fallback\) => \{[\s\S]{0,160}const region = parseRegion\(value\);[\s\S]{0,120}region must be one of \$\{REGION_IDS\.join\(", "\)\}/);
	assert.ok((index.match(/res\.statusCode = 400;[\s\S]{0,120}region must be one of \$\{REGION_IDS\.join\(", "\)\}/g) || []).length >= 3, "region query routes should reject unknown values");
	assert.match(index, /const region = parsedRegion \?\? regionOf\(config\);/);
	assert.match(index, /const region = regionInputOf\(body\?\.region, regionOf\(resolved\(\)\)\);/);
	assert.match(index, /const region = regionInputOf\(body\?\.region, activeRegion\);/);
	assert.match(client, /if \(!res\.ok \|\| json === null \|\| json\.ok !== true \|\| json\.region !== region\)/);
	assert.match(client, /cardsJson\.region === region \? cardsJson : null/);
	assert.match(client, /data\.region === region/);
	assert.match(client, /json\.region !== region\) \{[\s\S]{0,220}region mismatch/);
});

test("models and usage panels have no badges and each station owns its sidebar switch and refresh button", () => {
	const client = read("lib/client.js");
	const schema = read("lib/config-schema.js");
	const index = read("lib/index.js");
	assert.match(schema, /cnShowUsage: true,\s*interShowUsage: true,/);
	assert.match(schema, /cnShowUsage: "boolean",\s*interShowUsage: "boolean",/);
	assert.match(index, /patch\[stationRegion === "cn" \? "cnShowUsage" : "interShowUsage"\] = body\.showUsage;/);
	assert.match(index, /cnShowUsage: config\.cnShowUsage !== false,\s*interShowUsage: config\.interShowUsage !== false,/);
	assert.match(index, /cnShowUsage: next\.cnShowUsage !== false,\s*interShowUsage: next\.interShowUsage !== false,/);
	assert.match(client, /function stationShowUsageOf\(config, region\) \{[\s\S]{0,180}config\.cnShowUsage : config\.interShowUsage/);
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const usageStart = client.indexOf("function StationUsagePanel(props) {");
	const cardStart = client.indexOf("function DualStationCard(props) {");
	const models = client.slice(modelsStart, usageStart);
	const usage = client.slice(usageStart, cardStart);
	assert.match(models, /const signInBadge = config !== null && enabled && !signedIn\s*\? \{ text: t\("status\.signInFirst"\), className: "odg-badge odg-err" \}\s*: undefined;/);
	assert.match(models, /const head = h\(StationHead, \{ key: "head", t, region, badge: signInBadge, message: props\.message \}\);/);
	assert.match(usage, /const signInBadge = config !== null && enabled && !signedIn\s*\? \{ text: t\("status\.signInFirst"\), className: "odg-badge odg-err" \}\s*: undefined;/);
	assert.match(usage, /const head = h\(StationHead, \{ key: "head", t, region, badge: signInBadge, right: signedIn \? showToggle : undefined, message: props\.message \}\);/);
	assert.match(usage, /if \(!signedIn\) return h\("div", \{ className: "odg-station-block", "data-region": region \}, \[head\]\);/);
	assert.match(usage, /const toggleShowUsage = async \(\) => \{/);
	assert.match(usage, /body: JSON\.stringify\(\{ stationRegion: region, showUsage: next \}\)/);
	const toggleStart = usage.indexOf("const toggleShowUsage = async () => {");
	const toggleEnd = usage.indexOf("const load = react.useCallback", toggleStart);
	const toggleBody = usage.slice(toggleStart, toggleEnd);
	assert.match(toggleBody, /announceUsageVisibility\(region, next\);/);
	assert.doesNotMatch(toggleBody, /announceUsageRefresh/);
	assert.ok(toggleBody.indexOf("announceUsageVisibility(region, next);") < toggleBody.indexOf("await requestJson(API.config"), "sidebar visibility should update before the config save finishes");
	assert.match(toggleBody, /setShowUsage\(!next\);\s*announceUsageVisibility\(region, !next\);/);
	assert.match(client, /usageVisibilityListeners\.add\(onVisibility\)/);
	assert.match(client, /data: \{ \.\.\.section\.data, showUsage \}/);
	assert.match(usage, /const showToggle = h\("div", \{ key: "show", className: "odg-usage-head-toggle" \}, \[/);
	assert.match(usage, /"aria-checked": showUsage[\s\S]{0,240}onClick: \(\) => \{ void toggleShowUsage\(\); \}/);
	assert.match(usage, /key: "refresh",\s*type: "button",\s*className: "odg-btn odg-btn-compact",\s*onClick: \(\) => \{\s*announceUsageRefreshFor\(region\);\s*\}/);
	assert.match(usage, /usageRegionRefreshListeners\[region\]\.add\(onRefresh\)/);
	assert.doesNotMatch(client, /const usageSection = h\("div", \{ key: "usage", className: "odg-section" \}, \[[\s\S]{0,700}applyShowUsage/);
});

test("disabled account badge is dark gray and station toggles do not refetch the other station", () => {
	const client = read("lib/client.js");
	assert.match(client, /if \(status\.enabled !== true\) return \{ text: stationBadgeText\(t, region, t\("status\.disabledAccount"\)\), className: "odg-badge odg-disabled" \};/);
	assert.match(client, /\.odg-badge\.odg-disabled\{color:#4b5563\}/);
	assert.match(client, /\.odg-station-row\{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0;padding:8px 10px;border-radius:8px;background:color-mix\(in srgb,var\(--dsw-alias-interactive-bg-hover\) 50%,transparent\)\}/);
	assert.match(client, /\.odg-station-block\{[^}]*padding:10px 12px;border-radius:8px;background:color-mix\(in srgb,var\(--dsw-alias-interactive-bg-hover\) 50%,transparent\)/);
	assert.doesNotMatch(client, /\.odg-station-block\+\.odg-station-block\{/);
	const connStart = client.indexOf("function StationConnectionPanel(props) {");
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const usageStart = client.indexOf("function StationUsagePanel(props) {");
	const cardStart = client.indexOf("function DualStationCard(props) {");
	const conn = client.slice(connStart, modelsStart);
	const models = client.slice(modelsStart, usageStart);
	const usage = client.slice(usageStart, cardStart);
	const card = client.slice(cardStart);
	assert.match(conn, /\[region, effectBaseURL, effectDefaultApi, effectTest\.state, effectTest\.error\]/);
	assert.match(models, /\[region, ready, regionBase, regionDefaultApi\]/);
	assert.match(usage, /\[configShowUsage, region\]/);
	assert.match(usage, /announceUsageRefreshFor\(region\)/);
	assert.match(card, /announceUsageRefreshFor\(targetRegion\)/);
	assert.match(card, /announceUsageRefreshFor\(approvedRegion\)/);
	assert.doesNotMatch(card, /announceUsageRefresh\(\);/);
});

test("chat picker exposes Coding Plan and API providers per station and respects station enable switches", () => {
	const index = read("lib/index.js");
	const adapter = read("lib/adapter.js");
	assert.match(index, /const providerRouteFor = \(config, region\) => \{[\s\S]{0,340}return region === "cn" \? `\$\{root\}-cn` : `\$\{root\}-inter`;/);
	assert.match(index, /const providerApiRouteFor = \(config, region\) => `\$\{providerRouteFor\(config, region\)\}-api`;/);
	assert.match(index, /const adapterCn = makeAdapter\("cn"\);/);
	assert.match(index, /const adapterInter = makeAdapter\("inter"\);/);
	assert.match(index, /const adapterCnApi = makeAdapter\("cn", true\);/);
	assert.match(index, /const adapterInterApi = makeAdapter\("inter", true\);/);
	assert.match(index, /const registrarCn = createRegionRegistrar\("cn", adapterCn\);/);
	assert.match(index, /const registrarInter = createRegionRegistrar\("inter", adapterInter\);/);
	assert.match(index, /const createApiRegistrar = \(region, adapter\) => \{/);
	assert.match(index, /const registrarCnApi = createApiRegistrar\("cn", adapterCnApi\);/);
	assert.match(index, /const registrarInterApi = createApiRegistrar\("inter", adapterInterApi\);/);
	assert.match(index, /const route = \(\) => providerRouteFor\(resolved\(\), region\);/);
	assert.match(index, /const route = \(\) => providerApiRouteFor\(resolved\(\), region\);/);
	assert.match(index, /providerRoute: providerRouteFor\(config, region\),\s*models: regionModels\(config, region\)/);
	assert.match(adapter, /providerInfo\(provider\) \{[\s\S]{0,220}typeof configured === "function" \? configured\(\) : configured;[\s\S]{0,120}return \{ id: provider, name: name \?\? "OpenDesign" \};/);
	assert.match(index, /const regionTiers = new Map\(\);/);
	assert.match(index, /const regionBilling = new Map\(\);/);
	assert.match(index, /const apiProviderDisplayName = \(region\) => `OpenDesign API \$\{region === "cn" \? "国内站" : "国际站"\}`;/);
	assert.match(index, /const providerDisplayName = \(region\) => \{[\s\S]{0,260}state\.hasApi && !state\.hasPlan\) return apiProviderDisplayName\(region\);/);
	assert.match(index, /const rememberRegionTier = \(region, quota\) => \{[\s\S]{0,1500}regionBilling\.set\(region, \{ tier: raw, hasPlan, hasApi \}\);/);
	assert.match(index, /providerName: \(\) => apiMode \? apiProviderDisplayName\(region\) : providerDisplayName\(region\)/);
	assert.match(index, /refreshProviderNames = \(\) => \{[\s\S]{0,320}registrarCnApi\.refresh\(\);[\s\S]{0,120}registrarInterApi\.refresh\(\);/);
	assert.match(index, /for \(const region of REGION_IDS\) for \(const provider of \[providerRouteFor\(config, region\), providerApiRouteFor\(config, region\)\]\) if \(typeof provider === "string" && provider\.length > 0\) ctx\.emit\("llm\/models-updated", provider\);/);
	assert.match(adapter, /if \(config\.enabled === false\) return \[\];/);
	assert.match(adapter, /async listModels\(provider\) \{\s*if \(this\.dependencies\.options\(\)\.enabled === false\) return \[\];/);
	assert.match(index, /for \(const region of REGION_IDS\) \{\s*const models = regionModels\(config, region\);\s*const providers = \[providerRouteFor\(config, region\), providerApiRouteFor\(config, region\)\];/);
	assert.match(index, /if \(enabled && !selectionNeedsReselect\(selection, selection\.provider, models\)\) continue;/);
	assert.match(index, /regionChanged \|\| enabledChanged \|\| typeof body\.baseURL === "string"\) notifyModelsUpdated\(next\)/);
	assert.ok((index.match(/regionCatalogCache\.delete\(/g) || []).length >= 2, "login and logout should clear the station's cached catalog");
});

test("card usage panels show plan, wallet, windows and reset cards", () => {
	const client = read("lib/client.js");
	const usageStart = client.indexOf("function StationUsagePanel(props) {");
	const cardStart = client.indexOf("function DualStationCard(props) {");
	const panel = client.slice(usageStart, cardStart);
	const usageBlockStart = panel.indexOf("const usageBlock = () => {");
	const resetBlockStart = panel.indexOf("const resetCardsBlock = () => {");
	const controlsStart = panel.indexOf("const controls = h(\"div\", { key: \"controls\"");
	const planStart = panel.indexOf("const quotaForPlan =");
	const usageBlock = panel.slice(usageBlockStart, resetBlockStart);
	const resetBlock = panel.slice(resetBlockStart, controlsStart);
	const controls = panel.slice(controlsStart, planStart);
	assert.match(usageBlock, /className: "odg-usage-plain"/);
	assert.match(usageBlock, /className: "odgw-row-label"[\s\S]{0,420}className: "odgw-when"/);
	assert.match(usageBlock, /className: "odgw-barline"[\s\S]{0,500}className: "odgw-track"[\s\S]{0,420}className: "odgw-used"/);
	assert.match(usageBlock, /className: "odgw-used-prefix"[\s\S]{0,240}className: "odgw-used-value"/);
	assert.match(panel, /const planRow = h\("div", \{ key: "plan", className: "odg-usage-plan" \}, \[/);
	assert.match(panel, /className: "odg-usage-plan-name"/);
	assert.match(panel, /key: "name", className: "odg-usage-plan-name" \}, "OpenDesign"/);
	assert.match(usageBlock, /key: "payg"[\s\S]{0,700}key: "plan-meta"[\s\S]{0,700}nodes\.push\(\.\.\.quota\.windows\.map/);
	assert.match(usageBlock, /className: "odgw-row-label odg-plan-meta"[\s\S]{0,520}className: "odgw-when" \}, countdownContent\(t, t\("sw\.resetCardDue"\), due, refreshing\)/);
	assert.match(panel, /key: "refresh",\s*type: "button",\s*className: "odg-btn odg-btn-compact",\s*onClick: \(\) => \{\s*announceUsageRefreshFor\(region\);\s*\}\s*\}, t\("sw\.refresh"\)/);
	assert.match(panel, /const stack = \[planRow, usageBlock\(\), resetCardsBlock\(\)\]\.filter\(\(node\) => node !== null && node !== undefined\);\s*children\.push\(h\("div", \{ key: "usage-stack", className: "odg-usage-stack" \}, stack\)\);/);
	assert.match(resetBlock, /className: "odgw-resets"/);
	assert.match(resetBlock, /className: "odgw-resets-label"/);
	assert.match(resetBlock, /key: "use"[\s\S]{0,200}className: "odg-btn odg-btn-compact"/);
	assert.match(client, /\.odg-usage-plain\{display:flex;flex-direction:column;gap:6px;min-width:0\}/);
	assert.match(client, /\.odg-usage-plan\{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0\}/);
	assert.match(client, /\.odg-usage-plan-name\{font-size:13px;line-height:17px;/);
	assert.match(client, /\.odg-usage-plain \.odgw-row-label\{font-size:13px;line-height:17px;font-weight:400\}/);
	assert.match(client, /\.odg-usage-plain \.odgw-when\{font-size:12px;line-height:18px;font-weight:400\}/);
	assert.match(client, /\.odg-usage-plain \.odgw-used\{font-size:13px;line-height:17px;font-weight:400\}/);
	assert.match(client, /\.odg-station-block \.odgw-resets-label\{font-size:13px;line-height:17px\}/);
	assert.match(client, /\.odg-station-block \.odg-reset-kind\{font-size:12px;line-height:18px;font-weight:400\}/);
	assert.match(client, /\.odg-station-block \.odg-reset-text\{font-size:12px;line-height:18px;font-weight:400\}/);
	assert.match(client, /\.odg-usage-head-toggle\{display:flex;align-items:center;gap:8px;margin-left:auto\}/);
	assert.match(client, /\.odg-usage-plan \.odg-btn-compact,\.odg-station-block \.odgw-resets \.odg-btn-compact\{box-sizing:border-box;width:61\.1px;padding:0;text-align:center\}/);
	assert.match(client, /\.odgw-head \.odgw-refresh,\.odgw-resets \.odgw-resets-use\{box-sizing:border-box;width:47px;padding-left:0;padding-right:0;text-align:center\}/);
	assert.match(client, /\.odg-usage-stack\{display:flex;flex-direction:column;gap:6px;min-width:0\}/);
	assert.match(client, /\.odg-usage-stack \.odg-usage-plan,\.odg-usage-stack \.odgw-row-label,\.odg-usage-stack \.odgw-barline,\.odg-usage-stack \.odgw-resets-line,\.odg-usage-stack \.odg-reset-row\{min-height:20px;align-items:center\}/);
	assert.match(client, /\.odg-usage-stack \.odgw-resets\{gap:6px;margin-top:0\}/);
	assert.match(client, /\.odg-usage-stack \.odg-btn-compact\{min-height:20px;height:20px;border-radius:10px\}/);
	assert.match(client, /\.odg-window\{display:flex;flex-direction:column;gap:6px;min-width:0\}/);
	assert.match(client, /\.odgw-head\{[^}]*min-height:18px/);
	assert.match(client, /\.odgw-refresh\{[^}]*height:18px[^}]*line-height:16px/);
	assert.match(client, /\.odgw-row\{[^}]*gap:4px/);
	assert.match(client, /\.odgw-row-label\{[^}]*min-height:18px/);
	assert.match(client, /\.odgw-barline\{[^}]*min-height:18px/);
	assert.match(client, /\.odgw-resets\{[^}]*margin-top:0/);
	assert.match(client, /\.odgw-resets-line\{[^}]*min-height:18px/);
	assert.match(client, /\.odgw-resets-use\{[^}]*height:18px[^}]*line-height:16px/);
	assert.match(client, /\.odg-reset-row\{[^}]*min-height:18px/);
});

test("usage shows Coding Plan windows and API wallet together with multiplier labels", () => {
	const client = read("lib/client.js");
	assert.match(client, /"usage\.paygBalance": "API钱包"/);
	assert.match(client, /function paygBalanceOf\(quota, region\) \{/);
	assert.match(client, /const amount = region === "cn" \? \(cny \?\? usd\) : \(usd \?\? cny\);/);
	assert.match(client, /return \{ amount, currency: region === "cn" \? "CNY" : "USD" \};/);
	assert.match(client, /function hasPaygWallet\(quota\) \{/);
	assert.match(client, /function fmtMoney\(value, currency\) \{[\s\S]{0,220}currency === "CNY" \? "¥" : "\$"/);
	assert.match(client, /const showWallet = quota !== null && hasPaygWallet\(quota\);/);
	assert.match(client, /const rows = \[\];\s*if \(showWallet\) \{[\s\S]{0,520}className: "odgw-row-label odg-payg-row"[\s\S]{0,420}h\("span", \{ key: "amount", className: "odg-payg-amount" \}[\s\S]{0,900}if \(hasWindows\) \{[\s\S]{0,500}for \(const window of windows\) \{/);
	assert.match(client, /const nodes = \[\];\s*if \(hasPaygWallet\(quota\)\) \{[\s\S]{0,520}className: "odgw-row-label odg-payg-row"[\s\S]{0,420}h\("span", \{ key: "amount", className: "odg-payg-amount" \}[\s\S]{0,1200}key: "plan-meta"[\s\S]{0,900}nodes\.push\(\.\.\.quota\.windows\.map/);
	assert.match(client, /const titleText = "OpenDesign" \+ regionLabel;/);
	assert.match(client, /function codingPlanLabelOf\(plan\) \{[\s\S]{0,360}return name\.replace\(\/\^OpenDesign\\s\+\/, ""\);/);
	assert.match(client, /function planDueOf\(plan, t, now = Date\.now\(\)\) \{[\s\S]{0,360}fmtDuration/);
	assert.match(client, /\.odgw-row-label\.odg-payg-row>span:first-child,\.odgw-row-label\.odg-plan-meta>span:first-child\{font-weight:600;color:var\(--dsw-alias-label-primary\)\}/);
	assert.match(client, /\.odg-usage-plain \.odgw-row-label\.odg-plan-meta>span:first-child\{font-size:13px;line-height:17px\}/);
	assert.match(client, /\.odgw-row-label\.odg-plan-meta>span:first-child\{font-size:11px;line-height:15px\}/);
	assert.match(client, /const resetCardsBlock = \(\) => \{[\s\S]{0,360}if \(resetQuota !== null && resetQuota\.ok === true && !hasResetPlan\) return null;/);
	assert.match(client, /"models\.apiWalletMultiplier": "API钱包×\{mult\}"/);
	assert.match(client, /\.odg-api-mult\{display:inline-flex;align-items:center;box-sizing:border-box;min-height:18px;padding:1px 6px;border-radius:6px;font-size:12px;line-height:18px;font-weight:400;color:#2563eb;background:var\(--dsw-alias-interactive-bg-hover\);white-space:nowrap\}/);
	assert.match(client, /const multiplierRaw = refreshing \? null : typeof row\.multiplier === "number"[\s\S]{0,1800}className: "odg-api-mult"[\s\S]{0,700}className: resultBadge\.className/);
	assert.match(read("lib/index.js"), /const wantPlans = force \|\| plansRegion !== region/);
	assert.match(client, /\.odg-payg-amount\{flex:none;font-weight:400;color:#2563eb;font-variant-numeric:tabular-nums;white-space:nowrap\}/);
	const index = read("lib/index.js");
	assert.match(index, /wallet\.balanceUsd !== 0/);
	assert.match(index, /wallet\.balanceCny !== 0/);
	assert.match(index, /const multiplier = resolvedEntry\.multiplier \?\? resolvedEntry\.creditMultiplier;/);
});

test("usage refresh updates the clock used by plan, window and reset-card countdowns", () => {
	const client = read("lib/client.js");
	assert.match(client, /function planDueOf\(plan, t, now = Date\.now\(\)\) \{/);
	assert.match(client, /function resetCardText\(card, t, now = Date\.now\(\)\) \{/);
	assert.match(client, /const \[now, setNow\] = react\.useState\(\(\) => Date\.now\(\)\);/);
	assert.match(client, /const refresh = \(force\) => \{[\s\S]{0,420}setNow\(Date\.now\(\)\);[\s\S]{0,700}setRefreshing\(false\);\s*setNow\(Date\.now\(\)\);/);
	assert.match(client, /const loadRegion = react\.useCallback\(async \(region, force\) => \{\s*const seq = \+\+seqRef\.current\[region\];\s*setNow\(Date\.now\(\)\);/);
	assert.match(client, /finally \{\s*if \(seq === seqRef\.current\[region\]\) setNow\(Date\.now\(\)\);/);
	assert.match(client, /planDueOf\(planObj, t, now\)/);
	assert.match(client, /fmtDuration\(window\.resetAt - now, t\)/);
	assert.match(client, /resetCardDueContent\(card, t, now, section\.refreshing\)/);
	assert.match(client, /resetCardDueContent\(card, t, now, refreshing\)/);
	assert.match(client, /function countdownContent\(t, template, value, loading\) \{[\s\S]{0,520}className: "odgw-spinner", "aria-label": t\("loading"\)/);
	assert.match(client, /countdownContent\(t, t\("sw\.resetCardDue"\), due, section\.refreshing\)/);
	assert.match(client, /countdownContent\(t, t\("sw\.resets"\), fmtDuration\(window\.resetAt - now, t\), section\.refreshing\)/);
	assert.match(client, /countdownContent\(t, t\("sw\.resetCardDue"\), due, refreshing\)/);
	assert.match(client, /countdownContent\(t, t\("sw\.resets"\), fmtDuration\(window\.resetAt - now, t\), refreshing\)/);
});

test("sidebar and settings typography keep only the intended bold text and match station-label size", () => {
	const client = read("lib/client.js");
	assert.match(client, /\.odgw-title\{[^}]*font-weight:600\}/);
	assert.match(client, /\.odgw-resets-label\{[^}]*font-weight:600\}/);
	assert.match(client, /\.odgw-refresh\{[^}]*font-weight:400/);
	assert.match(client, /\.odgw-used\{[^}]*font-weight:400/);
	assert.match(client, /\.odgw-resets-use\{[^}]*font-weight:400/);
	assert.match(client, /\.odgw-rail\{[^}]*font-weight:400/);
	assert.match(client, /\.odg-reset-kind\{[^}]*font-weight:400\}/);
	assert.match(client, /\.odg-usage-plan-name\{[^}]*font-weight:600/);
	assert.match(client, /\.odg-station-name\{font-size:13px;line-height:17px;color:var\(--dsw-alias-label-primary\);font-weight:600\}/);
	assert.match(client, /\.odg-badge\{[^}]*font-size:12px;font-weight:400;line-height:18px/);
	assert.match(client, /\.odg-btn\{[^}]*font-size:13px;font-weight:400;line-height:17px/);
	assert.match(client, /\.odg-cand-name\{font-size:13px;line-height:17px;color:var\(--dsw-alias-label-primary\);font-weight:400/);
	assert.match(client, /\.odg-btn-compact\{[^}]*font-size:12px;line-height:18px\}/);
	assert.match(client, /\.odg-model-row-actions \.odg-btn-compact\{min-height:20px;height:20px;padding:0 8px;border-radius:10px\}/);
});

test("every reset card confirms in a popup and refresh buttons show spinner while loading", () => {
	const client = read("lib/client.js");
	assert.match(client, /if \(typeof window !== "undefined" && typeof window\.confirm === "function" && !window\.confirm\(t\("sw\.resetConfirm"\)\)\) return;[\s\S]{0,180}void useCardReset\(card\.id\);/);
	assert.match(client, /if \(typeof window !== "undefined" && typeof window\.confirm === "function" && !window\.confirm\(t\("sw\.resetConfirm"\)\)\) return;[\s\S]{0,120}void useResetCard\(region, card\.id\);/);
	assert.match(client, /\.odgw-spinner\{[^}]*animation:odgw-spin \.8s linear infinite/);
	assert.match(client, /@keyframes odgw-spin\{to\{transform:rotate\(360deg\)\}\}/);
	assert.match(client, /section\.refreshing\s*\? h\("span", \{ className: "odgw-spinner", "aria-label": t\("loading"\) \}\)/);
	assert.match(client, /refreshing\s*\? h\("span", \{ className: "odgw-spinner", "aria-label": t\("loading"\) \}\)/);
	assert.match(client, /if \(!next\.refreshing\)/);
	assert.match(client, /const refresh = \(force\) => \{\s*if \(!alive\) return;\s*pending \+= 1;\s*setRefreshing\(true\);/);
	assert.match(client, /usageRegionRefreshListeners\[region\]\.add\(onRefresh\)/);
	assert.match(client, /refreshing: false/);
});

test("transient messages live at each station block's top right, left of badges, and auto-dismiss after 5 seconds", () => {
	const client = read("lib/client.js");
	const cardStart = client.indexOf("function DualStationCard(props) {");
	const card = client.slice(cardStart);
	assert.match(card, /const \[messages, setMessages\] = react\.useState\(emptyMessageMap\);/);
	assert.match(card, /const showMessage = react\.useCallback\(\(slot, text, tone\) => \{[\s\S]{0,900}\}, 5000\);/);
	assert.match(card, /if \(messageTimersRef\.current\[slot\] !== null\) clearTimeout\(messageTimersRef\.current\[slot\]\);/);
	assert.match(card, /const normalizedTone = tone === "ok" \? "ok" : tone === "loading" \? "loading" : "err";/);
	assert.match(client, /function messageSlotKey\(section, region\) \{\s*return section \+ ":" \+ region;\s*\}/);
	assert.match(client, /function emptyMessageMap\(value\) \{[\s\S]{0,420}SIDEBAR_REGIONS/);
	assert.match(card, /const sectionTitle = \(key, titleKey\) => h\("div", \{ key, className: "odg-section-head" \}, \[\s*h\("h3", \{ key: "text", className: "odg-section-title" \}, t\(titleKey\)\)\s*\]\);/);
	assert.match(card, /sectionTitle\("title", "login\.title"\)/);
	assert.match(card, /sectionTitle\("title", "section\.connection"\)/);
	assert.match(card, /sectionTitle\("title", "section\.models"\)/);
	assert.match(card, /sectionTitle\("title", "section\.usage"\)/);
	assert.match(card, /const slot = messageSlotKey\("connection", value\);[\s\S]{0,420}message: messages\[slot\],\s*onMessage: \(text, tone\) => showMessage\(slot, text, tone\)/);
	assert.match(card, /const slot = messageSlotKey\("models", value\);[\s\S]{0,420}message: messages\[slot\],\s*onMessage: \(text, tone\) => showMessage\(slot, text, tone\)/);
	assert.match(card, /const slot = messageSlotKey\("usage", value\);[\s\S]{0,420}message: messages\[slot\],\s*onMessage: \(text, tone\) => showMessage\(slot, text, tone\)/);
	assert.match(card, /h\(StationMessage, \{ key: "msg", message: messages\["account:" \+ value\] \}\),\s*h\("span", \{ key: "badge"/);
	assert.doesNotMatch(card, /showMessage\("account",/);
	assert.doesNotMatch(card, /showMessage\("account", t\("login\.(approved|loggedOut)"/);
	assert.match(card, /showMessage\(messageSlotKey\("account", targetRegion\), interpolate\(t\("login\.failed"\)/);
	const connStart = client.indexOf("function StationConnectionPanel(props) {");
	const connEnd = client.indexOf("function StationModelsPanel(props) {", connStart);
	const connPanel = client.slice(connStart, connEnd);
	assert.doesNotMatch(connPanel, /onMessage\?\.\(t\("test\.success"/);
	assert.match(connPanel, /const children = \[h\(StationHead, \{ key: "head", t, region, badge, message: props\.message \}\)\];/);
	const usageStart = client.indexOf("function StationUsagePanel(props) {");
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const models = client.slice(modelsStart, usageStart);
	const usage = client.slice(usageStart, cardStart);
	assert.match(models, /const head = h\(StationHead, \{ key: "head", t, region, badge: signInBadge, message: props\.message \}\);/);
	assert.match(usage, /const head = h\(StationHead, \{ key: "head", t, region, badge: signInBadge, right: signedIn \? showToggle : undefined, message: props\.message \}\);/);
	assert.match(client, /function StationHead\(props\) \{[\s\S]{0,1300}props\.message[\s\S]{0,400}className: "odg-station-head-right"[\s\S]{0,300}h\(StationMessage, \{ key: "msg", message: props\.message \}\),\s*rightNode/);
	assert.match(client, /function StationMessage\(props\) \{[\s\S]{0,500}className: "odg-station-msg " \+ toneClass/);
	assert.doesNotMatch(card, /className: "odg-line odg-err", "aria-live": "polite", role: "alert" \}, interpolate\(t\("status\.fetchFailed"/);
	assert.doesNotMatch(card, /key: "lline"|key: "show-line"|key: "error", className: "odg-line odg-err"/);
	assert.match(client, /\.odg-station-head-right\{[^}]*justify-content:flex-end[^}]*min-width:0/);
	assert.match(client, /\.odg-station-msg\{[^}]*text-align:right;font-size:12px;line-height:18px/);
	assert.match(client, /\.odg-station-msg\.odg-loading\{color:var\(--dsw-alias-label-tertiary\)\}/);
	assert.doesNotMatch(client, /\.odg-section-msg\{|\.odg-section-msg-action\{/);
	assert.match(client, /"sw\.resetUsed": "重置卡使用成功"/);
	assert.match(client, /}, 5000\);/);
	const boundaryStart = client.indexOf("class CardErrorBoundary extends react.Component");
	const boundaryEnd = client.indexOf("const inject = [", boundaryStart);
	const boundary = client.slice(boundaryStart, boundaryEnd);
	assert.match(boundary, /if \(this\.state\.error !== null && this\.state\.error !== undefined\) \{\s*return null;/);
	assert.doesNotMatch(boundary, /渲染失败/);
});

test("model tests render per-row availability badges", () => {
	const client = read("lib/client.js");
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const usageStart = client.indexOf("function StationUsagePanel(props) {", modelsStart);
	const models = client.slice(modelsStart, usageStart);
	assert.match(models, /const \[checkResults, setCheckResults\] = react\.useState\(\{\}\);/);
	assert.match(models, /const checks = Array\.isArray\(json\.checks\) \? json\.checks : \[\];/);
	assert.match(models, /availability === "available"\s*\? "available"\s*: availability === "unavailable" \|\| availability === "blocked" \? "unavailable" : "noResponse"/);
	assert.match(models, /const resultBadge = checkResult === "available"[\s\S]{0,360}checkResult === "unavailable"[\s\S]{0,300}checkResult === "noResponse"/);
	assert.match(models, /text: t\("check\.available"\), className: "odg-badge odg-ok"/);
	assert.match(models, /text: t\("check\.unavailableShort"\), className: "odg-badge odg-err"/);
	assert.match(models, /text: t\("check\.noResponse"\), className: "odg-badge"/);
	assert.match(models, /h\("div", \{ key: "actions", className: "odg-model-row-actions" \}, \[[\s\S]{0,900}className: resultBadge\.className[\s\S]{0,400}key: "efforts"/);
	assert.match(models, /requestJson\(API\.info \+ "\?region=" \+ encodeURIComponent\(region\) \+ "&force=1"\)/);
	assert.match(models, /const canEditEffort = reasoning && checkResult === "available" && !refreshing && !checking && !selecting;/);
	assert.match(models, /disabled: !canEditEffort,[\s\S]{0,200}if \(canEditEffort\) toggleEffortMenu\(row, event\);/);
	assert.match(models, /const toggleEffort = async \(row, effort\) => \{\s*if \(refreshing \|\| checking \|\| selecting \|\| checkResults\[row\.id\] !== "available"\) return;/);
	assert.match(models, /const readModels = async \(\) => \{[\s\S]{0,260}setEffortMenu\(null\);\s*setEffortSelected\(\[\]\);[\s\S]{0,220}&force=1/);
	assert.match(models, /const selectedEfforts = Array\.isArray\(currentRow\.selectedEfforts\) \? \[\.\.\.currentRow\.selectedEfforts\] : undefined;/);
	assert.match(client, /"check\.available": "可用"/);
	assert.match(client, /"check\.unavailableShort": "不可用"/);
	assert.match(client, /"check\.noResponse": "无响应"/);
});

test("reasoning effort menu adds exclusive default switches per level", () => {
	const client = read("lib/client.js");
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const usageStart = client.indexOf("function StationUsagePanel(props) {", modelsStart);
	const models = client.slice(modelsStart, usageStart);
	assert.match(client, /"models\.effortDefault": "默认"/);
	assert.match(client, /"models\.effortDefault": "Default"/);
	assert.match(client, /\.odg-effort-menu\{[^}]*width:220px/);
	assert.match(client, /\.odg-effort-option\{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 6px;border-radius:6px;white-space:nowrap\}/);
	assert.match(client, /\.odg-effort-choice\{display:flex;align-items:center;gap:8px;min-width:0;cursor:pointer\}/);
	assert.match(client, /\.odg-effort-default\{display:flex;align-items:center;gap:4px;flex:none\}/);
	assert.match(models, /defaultEffort: typeof row\.defaultEffort === "string" && row\.defaultEffort\.length > 0 \? row\.defaultEffort : null/);
	assert.match(models, /const toggleDefaultEffort = async \(row, effort\) => \{/);
	assert.match(models, /if \(previousDefault === effort\) return;/);
	assert.match(models, /currentModelPreferences\(row\.id, selectedEfforts, effort\)/);
	assert.match(models, /const isDefault = typeof effortMenuRow\.defaultEffort === "string" && effortMenuRow\.defaultEffort === effort;/);
	assert.match(models, /role: "switch",\s*className: "odg-switch odg-effort-default-switch",\s*"aria-checked": isDefault,/);
	assert.match(models, /void toggleDefaultEffort\(effortMenuRow, effort\);/);
});

test("login success refreshes models and outside clicks close the effort menu", () => {
	const client = read("lib/client.js");
	const cardStart = client.indexOf("function DualStationCard(props) {");
	const card = client.slice(cardStart, client.indexOf("class CardErrorBoundary", cardStart));
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const usageStart = client.indexOf("function StationUsagePanel(props) {", modelsStart);
	const models = client.slice(modelsStart, usageStart);
	assert.match(card, /const \[modelRefreshNonce, setModelRefreshNonce\] = react\.useState\(\{ cn: 0, inter: 0 \}\);/);
	assert.match(card, /const requestModelRefreshFor = react\.useCallback\(\(value\) => \{[\s\S]{0,260}setModelRefreshNonce\(\(current\) => \(\{ \.\.\.current, \[value\]: current\[value\] \+ 1 \}\)\);/);
	assert.match(card, /if \(json\.state === "approved"\) \{[\s\S]{0,320}await loadAccountState\(\);[\s\S]{0,320}announceUsageRefreshFor\(approvedRegion\);[\s\S]{0,160}requestModelRefreshFor\(approvedRegion\);/);
	assert.match(card, /key: value \+ ":" \+ String\(modelRefreshNonce\[value\] \?\? 0\),/);
	assert.match(models, /const effortMenuRef = react\.useRef\(null\);/);
	assert.match(models, /const closeOnOutside = \(event\) => \{[\s\S]{0,620}setEffortMenu\(null\);\s*setEffortSelected\(\[\]\);/);
	assert.match(models, /typeof target\.closest === "function" && target\.closest\("\[data-effort-trigger\]"\) !== null/);
	assert.match(models, /document\.addEventListener\("pointerdown", closeOnOutside\);\s*document\.addEventListener\("click", closeOnOutside\);/);
	assert.match(models, /ref: effortMenuRef,[\s\S]{0,120}className: "odg-effort-menu"/);
});

test("dynamic button labels reserve the widest label so buttons never change width", () => {
	const client = read("lib/client.js");
	assert.match(client, /function stableButtonLabel\(text, variants\) \{[\s\S]{0,520}className: "odg-btn-label-stack"/);
	assert.match(client, /\.odg-btn-label-stack\{display:inline-grid;align-items:center;justify-items:center;min-width:0\}/);
	assert.match(client, /\.odg-btn-label\{grid-area:1\/1;white-space:nowrap\}/);
	assert.match(client, /\.odg-btn-label-ghost\{visibility:hidden;pointer-events:none\}/);
	const cardStart = client.indexOf("function DualStationCard(props) {");
	const card = client.slice(cardStart, client.indexOf("class CardErrorBoundary", cardStart));
	assert.match(card, /stableButtonLabel\(startLabel, \[t\("login\.start"\), t\("login\.restart"\), t\("login\.authorizing"\)\]\)/);
	assert.match(card, /stableButtonLabel\(logoutLabel, \[t\("login\.logout"\), t\("login\.loggingOut"\)\]\)/);
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const usageStart = client.indexOf("function StationUsagePanel(props) {", modelsStart);
	const models = client.slice(modelsStart, usageStart);
	assert.match(models, /stableButtonLabel\(fetchLabel, \[t\("btn\.refreshModels"\), t\("btn\.fetching"\)\]\)/);
	const usage = client.slice(usageStart, cardStart);
	assert.match(usage, /disabled: resetBusy,[\s\S]{0,300}\}, t\("sw\.resetUse"\)\)/);
	assert.match(client, /disabled: section\.resetting,[\s\S]{0,300}\}, t\("sw\.resetUse"\)\)/);
});

test("model panels summarize totals below the list and refresh also tests models", () => {
	const client = read("lib/client.js");
	const modelsStart = client.indexOf("function StationModelsPanel(props) {");
	const usageStart = client.indexOf("function StationUsagePanel(props) {", modelsStart);
	const models = client.slice(modelsStart, usageStart);
	assert.match(client, /"models\.summaryTotal": "总计 \{n\} 个模型"/);
	assert.match(client, /"models\.summaryEnabled": "已启用 \{n\} 个模型"/);
	assert.match(client, /"models\.summaryAvailable": "可用 \{n\} 个模型"/);
	assert.match(client, /"models\.summaryUnavailable": "不可用 \{n\} 个模型"/);
	assert.match(client, /"models\.summaryNoResponse": "无响应 \{n\} 个模型"/);
	assert.match(client, /"models\.selectAvailable": "全选可用"/);
	assert.match(client, /"models\.selectAll": "全选所有"/);
	assert.match(client, /"models\.selectNone": "全不选"/);
	assert.match(models, /const enabledCount = candidates\.filter\(\(row\) => row\.enabled !== false\)\.length;/);
	assert.match(models, /const entryRefreshRef = react\.useRef\(false\);/);
	assert.match(models, /if \(!entryRefreshRef\.current\) \{\s*entryRefreshRef\.current = true;\s*let completed = false;\s*void readModels\(\)\.then\(\(\) => \{\s*completed = true;\s*\}\);/);
	assert.match(models, /const availabilityCounts = \{ available: 0, unavailable: 0, noResponse: 0 \};/);
	assert.match(models, /children\.push\(h\("div", \{ key: "summary", className: "odg-model-summary-row" \}, \[/);
	assert.match(models, /h\("div", \{ key: "text", className: "odg-hint odg-model-summary", "aria-live": "polite" \}, \[[\s\S]{0,900}modelSummarySegment\(t, "total", t\("models\.summaryTotal"\), candidates\.length, refreshing\),[\s\S]{0,220}modelSummarySegment\(t, "enabled", t\("models\.summaryEnabled"\), enabledCount, refreshing\),[\s\S]{0,220}modelSummarySegment\(t, "available", t\("models\.summaryAvailable"\), availabilityCounts\.available, checking \|\| refreshing\),[\s\S]{0,220}modelSummarySegment\(t, "unavailable", t\("models\.summaryUnavailable"\), availabilityCounts\.unavailable, checking \|\| refreshing\),[\s\S]{0,220}modelSummarySegment\(t, "noResponse", t\("models\.summaryNoResponse"\), availabilityCounts\.noResponse, checking \|\| refreshing\)/);
	assert.match(models, /h\("button", \{\s*key: "select",\s*type: "button",\s*className: "odg-btn odg-btn-compact",\s*disabled: selecting \|\| refreshing \|\| checking,\s*onClick: \(\) => \{ void selectModels\(\); \}\s*\}, selectLabel\)/);
	assert.match(models, /const orderedCandidates = orderedModelCandidates\(candidates, checkResults, duplicateFamilyIds\);/);
	assert.match(models, /const selectMode = modelSelectionMode\(candidates, checkResults\);/);
	assert.match(models, /const selectModels = async \(\) => \{[\s\S]{0,1500}await runModelWrite\(API\.updateModels, \{ region, models: preferences \}\);/);
	assert.match(models, /const readModels = async \(\) => \{[\s\S]{0,900}await runAvailabilityCheck\(\);[\s\S]{0,160}setRefreshing\(false\);/);
	assert.match(models, /const readModels = async \(\) => \{[\s\S]{0,220}setRefreshing\(true\);[\s\S]{0,180}setCheckResults\(\{\}\);/);
	assert.match(models, /const checkResult = refreshing \? null : checkResults\[row\.id\];/);
	assert.match(models, /const runAvailabilityCheck = async \(\) => \{[\s\S]{0,160}setChecking\(true\);/);
	assert.doesNotMatch(models, /const checkAvailability =|key: "check"|btn\.check/);
	assert.match(models, /disabled: refreshing \|\| checking,/);
	assert.match(models, /const listed = currentInfo !== null && Array\.isArray\(currentInfo\.candidates\) \? currentInfo\.candidates : \[\];/);
	assert.match(client, /\.odg-hint\{margin:0;font-size:12px;line-height:18px/);
	assert.match(client, /\.odg-model-summary-row\{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0\}/);
	assert.match(client, /\.odg-model-summary\{flex:1 1 auto;min-width:0\}/);
	assert.match(client, /\.odg-model-summary-row>\.odg-btn\{box-sizing:border-box;flex:none;width:82px;padding:0;text-align:center;white-space:nowrap\}/);
	assert.match(client, /\.odg-model-summary-row>\.odg-btn,\.odg-usage-stack \.odg-btn-compact\{min-height:20px;height:20px;border-radius:10px\}/);
	assert.match(client, /\.odg-usage-plan \.odg-btn-compact,\.odg-station-block \.odgw-resets \.odg-btn-compact\{box-sizing:border-box;width:61\.1px;padding:0;text-align:center\}/);
	assert.match(client, /\.odg-model-summary-item\{white-space:nowrap\}/);
	assert.match(client, /function modelSummarySegment\(t, key, template, count, loading\) \{[\s\S]{0,680}className: "odgw-spinner"/);
	assert.match(client, /\.odg-list\{[^}]*max-height:440px[^}]*overflow-y:auto/);
	assert.match(client, /\.odg-model-item\{[^}]*height:34px[^}]*box-sizing:border-box\}/);
	assert.match(client, /\.odg-model-row\{[^}]*height:30px[^}]*box-sizing:border-box\}/);
});

test("model display order persists between visits and updates after availability checks", () => {
	const client = read("lib/client.js");
	const index = read("lib/index.js");
	assert.match(client, /order: "\/dsh-opendesign-connect\/model-order"/);
	assert.match(client, /const persistModelOrder = \(rows\) => \{[\s\S]{0,500}requestJson\(API\.order,[\s\S]{0,260}body: JSON\.stringify\(\{ region, order \}\)[\s\S]{0,160}\}\)\.catch\(\(\) => undefined\);/);
	assert.match(client, /persistModelOrder\(orderedModelCandidates\(listed, next, duplicateModelFamilyIds\(listed\)\)\);/);
	assert.match(index, /const orderedCandidateIds = orderModelIds\(candidateIds, await readModelOrder\(region\)\);/);
	assert.match(index, /candidates: orderedCandidateIds\.map\(\(id\) => modelRow\(id, configuredById\.get\(id\), config, region, entry\.catalog\)\),/);
	assert.match(index, /path: "\/dsh-opendesign-connect\/model-order"/);
	assert.match(index, /const order = await saveModelOrder\(region, body\.order\);/);
});

test("model writes reuse the cached catalog when every enabled id is already stored", () => {
	const index = read("lib/index.js");
	assert.match(index, /const catalogForWrite = async \(config, region, needsLiveCatalog\) => \{/);
	assert.match(index, /const entry = await catalogForWrite\(config, region, enabledItems\.some\(\(item\) => !existingIds\.has\(item\.id\)\)\);/);
	assert.match(index, /const entry = await catalogForWrite\(config, region, true\);/);
});

test("model preferences persist only enabled models as complete entries", () => {
	const index = read("lib/index.js");
	assert.match(index, /enabledModelEntries,/);
	assert.match(index, /mergeModelStorage,/);
	assert.match(index, /modelEntryForStorage,/);
	assert.match(index, /const enabledItems = items\s*\.filter\(\(item\) => item\.enabled !== false\)\s*\.map\(\(item\) => \(\{ \.\.\.item, enabled: true \}\)\);/);
	assert.match(index, /const entries = mergeModelStorage\(items, models, enabledEntries\);/);
	assert.match(index, /const active = enabledModelEntries\(models\);[\s\S]{0,2200}entries = active\.filter\(\(entry\) => entry\.id !== id\);/);
	assert.match(index, /const active = enabledModelEntries\(existing\);[\s\S]{0,600}models = buildModelEntries\(syncedIds, active\)\.map\(modelEntryForStorage\);/);
	assert.match(index, /const requestedEfforts = Array\.isArray\(body\.selectedEfforts\)[\s\S]{0,700}if \(requestedEfforts !== undefined\) target = \{ \.\.\.target, selectedEfforts: requestedEfforts \};/);
	assert.match(index, /defaultEffort: resolvedEntry\.defaultEffort/);
	assert.match(index, /const requestedDefaultEffort = body\.defaultEffort === null/);
});

test("models-check probes every model in the displayed list, including disabled models", () => {
	const index = read("lib/index.js");
	assert.match(index, /import \{ classifyProbeAvailability \} from "\.\/probe\.js";/);
	assert.match(index, /return probeWireCredential\([\s\S]{0,260}\.then\(classifyProbeAvailability\);/);
	const start = index.indexOf('path: "/dsh-opendesign-connect/models-check"');
	const end = index.indexOf("model availability route", start);
	assert.ok(start > 0 && end > start, "models-check route should exist");
	const route = index.slice(start, end);
	assert.doesNotMatch(route, /servedEntries/);
	assert.match(route, /const models = regionModels\(config, region\);/);
	assert.match(route, /const liveSet = new Set\(entry\.liveIds\);/);
	assert.match(route, /for \(const item of models\) \{\s*if \(\(liveSet\.has\(item\.id\) \|\| entry\.liveIds\.length === 0\) && !candidateIds\.includes\(item\.id\)\) candidateIds\.push\(item\.id\);\s*\}/);
	assert.match(route, /for \(const id of entry\.liveIds\) \{\s*if \(!candidateIds\.includes\(id\)\) candidateIds\.push\(id\);\s*\}/);
	assert.match(route, /const checks = await mapLimit\(candidateIds, 4, async \(id\) => \{/);
	assert.match(route, /const stored = configuredById\.get\(id\);/);
});

test("official model maximum output is read during refresh and persisted for both stations", () => {
	const index = read("lib/index.js");
	const specs = read("lib/model-specs.js");
	assert.match(index, /import \{ fetchOfficialModelLimits \} from "\.\/model-specs\.js";/);
	assert.match(index, /const applyOfficialModelLimits = async \(merged\) => \{/);
	assert.match(index, /fetchOfficialModelLimits\(\{ modelIds: merged\.liveIds \}\)/);
	assert.match(index, /entry\.maxTokensSource = "official";/);
	assert.match(index, /const officialLimits = await applyOfficialModelLimits\(merged\);/);
	assert.match(index, /const syncedConfig = await syncOfficialMaxTokens\(config, region, officialLimits\);/);
	assert.match(index, /await syncOfficialMaxTokens\(config, region, officialLimits\);/);
	assert.match(index, /maxTokensSyncInflight/);
	assert.match(index, /const currentConfig = resolved\(\);\s*const existing = modelsOf\(currentConfig\);/);
	assert.match(specs, /export async function fetchOfficialModelLimits/);
	assert.match(specs, /最大输出/);
	assert.match(specs, /slugCandidatesForModel/);
});
