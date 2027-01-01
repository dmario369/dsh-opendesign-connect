// dsh-opendesign-connect — browser half.
// Provides the dual-station settings card and sidebar usage widget.
window.__ModuleLoader__.load({
	id: "dsh-opendesign-connect",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		var react = require("react");
		var h = react.createElement;

		// ── locale dictionaries ──
		const NS = "dsh-opendesign-connect";
		const zh = {
			"loading": "读取中…",
			"section.connection": "连接",
			"section.models": "模型",
			"section.usage": "额度与用量",
			"field.baseUrl": "网关地址",
			"field.defaultApi": "接口协议",
			"api.chat": "Chat Completions",
			"api.responses": "Responses",
			"api.messages": "Messages",
			"key.configured": "已登录可用",
			"key.unavailable": "已登录不可用",
			"key.notLoggedIn": "未登录",
			"btn.test": "测试连接",
			"btn.fetching": "刷新中…",
			"btn.refreshModels": "刷新模型",
			"btn.editEfforts": "编辑推理等级",
			"check.available": "可用",
			"check.unavailableShort": "不可用",
			"check.noResponse": "无响应",
			"btn.copyLink": "复制授权链接",
			"status.saveFailed": "保存失败：{msg}",
			"test.untested": "未测试",
			"test.testing": "测试中",
			"test.success": "连接成功",
			"test.failed": "连接失败",
			"status.signInFirst": "请先登录",
			"status.disabledAccount": "未启用",
			"status.fetchFailed": "读取失败：{msg}",
			"status.updateFailed": "保存模型设置失败：{msg}",
			"models.all": "尚未固定模型清单，当前提供全部可用模型。",
			"models.none": "还没有可用模型：在上方「账号」完成登录后点「刷新模型」。",
			"models.noMatch": "没有匹配的模型。",
			"models.search": "搜索模型",
			"models.plansError": "套餐信息读取失败：{msg}",
			"models.toggle": "启用或停用模型",
			"models.effortPanel": "推理等级",
			"models.effortDefault": "默认",
			"models.summaryTotal": "总计 {n} 个模型",
			"models.summaryEnabled": "已启用 {n} 个模型",
			"models.summaryAvailable": "可用 {n} 个模型",
			"models.summaryUnavailable": "不可用 {n} 个模型",
			"models.summaryNoResponse": "无响应 {n} 个模型",
			"models.selectAvailable": "全选可用",
			"models.selectAll": "全选所有",
			"models.selectNone": "全不选",
			"models.apiWalletMultiplier": "API钱包×{mult}",
			"usage.show": "侧边栏显示",
			"usage.saveFailed": "用量设置保存失败：{msg}",
			"login.title": "账号",
			"region.inter": "国际站",
			"region.cn": "国内站",
			"region.switchFailed": "切换地区失败：{msg}",
			"login.desc": "登录时将自动打开浏览器进行授权，未自动打开请点击复制授权链接按钮手动在浏览器中打开。",
			"login.desc2": "授权成功后自动保存控制密钥与推理密钥到本地，用于模型调用与额度查询，插件不会上传用户的密钥。",
			"login.start": "登录账号",
			"login.authorizing": "授权中...",
			"login.restart": "重新登录",
			"login.logout": "退出登录",
			"login.loggingOut": "退出中…",
			"login.logoutConfirm": "确定退出当前 OpenDesign 账号吗？",
			"login.expired": "登录已过期：{msg}",
			"login.denied": "登录被拒绝：{msg}",
			"login.failed": "登录失败：{msg}",
			"usage.quotaFailed": "额度读取失败：{msg}",
			"usage.plan": "套餐：{name}",
			"usage.planDays": "套餐：{name} · {days} 天后续费",
			"usage.paygBalance": "API钱包",
			"sw.regionCn": " · 国内站",
			"sw.regionInter": " · 国际站",
			"sw.refresh": "刷新",
			"sw.loading": "读取中…",
			"sw.failed": "读取失败：{msg}",
			"sw.quotaFailed": "额度：{msg}",
			"sw.resets": "{time} 后重置",
			"sw.lessThanMin": "<1分钟",
			"sw.usedPct": "已用 {pct}%",
			"sw.usedPrefix": "已用",
			"sw.usedValue": "{pct}%",
			"sw.rail": "OpenDesign Connect 用量",
			"sw.resetLabel": "重置卡",
			"sw.resetCardDue": "{remaining}后到期",
			"sw.resetNone": "没有可用的重置卡",
			"sw.resetUse": "使用",
			"sw.resetConfirm": "用 1 张重置卡清空当前用量窗口？不可撤销。",
			"sw.resetUsed": "重置卡使用成功",
			"sw.resetFailed": "重置卡使用失败：{msg}",
			"sw.resetCardsFailed": "重置卡读取失败：{msg}"
		};
		const en = {
			"loading": "Loading…",
			"section.connection": "Connection",
			"section.models": "Models",
			"section.usage": "Quota and usage",
			"field.baseUrl": "Gateway base URL",
			"field.defaultApi": "API protocol",
			"api.chat": "Chat Completions",
			"api.responses": "Responses",
			"api.messages": "Messages",
			"key.configured": "Signed in, ready",
			"key.unavailable": "Signed in, unavailable",
			"key.notLoggedIn": "Not signed in",
			"btn.test": "Test connection",
			"btn.fetching": "Refreshing…",
			"btn.refreshModels": "Refresh models",
			"btn.editEfforts": "Edit reasoning levels",
			"check.available": "Available",
			"check.unavailableShort": "Unavailable",
			"check.noResponse": "No response",
			"btn.copyLink": "Copy authorization link",
			"status.saveFailed": "Save failed: {msg}",
			"test.untested": "Not tested",
			"test.testing": "Testing",
			"test.success": "Connected",
			"test.failed": "Connection failed",
			"status.signInFirst": "Please sign in",
			"status.disabledAccount": "Disabled",
			"status.fetchFailed": "Fetch failed: {msg}",
			"status.updateFailed": "Saving model settings failed: {msg}",
			"models.all": "No fixed list yet; every available model is served.",
			"models.none": "No models yet — sign in from the Account section above, then press “Refresh models”.",
			"models.noMatch": "No matching models.",
			"models.search": "Search models",
			"models.plansError": "Plan metadata read failed: {msg}",
			"models.toggle": "Enable or disable model",
			"models.effortPanel": "Reasoning levels",
			"models.effortDefault": "Default",
			"models.summaryTotal": "Total {n} models",
			"models.summaryEnabled": "Enabled {n} models",
			"models.summaryAvailable": "Available {n} models",
			"models.summaryUnavailable": "Unavailable {n} models",
			"models.summaryNoResponse": "No response {n} models",
			"models.selectAvailable": "Available",
			"models.selectAll": "All",
			"models.selectNone": "None",
			"models.apiWalletMultiplier": "API wallet×{mult}",
			"usage.show": "Show in sidebar",
			"usage.saveFailed": "Saving the usage setting failed: {msg}",
			"login.title": "Account",
			"region.inter": "International",
			"region.cn": "China",
			"region.switchFailed": "Could not switch region: {msg}",
			"login.desc": "Signing in opens your browser for authorization automatically. If it does not open, use the Copy authorization link button to open the page manually in your browser.",
			"login.desc2": "After approval, the control and runtime keys are saved locally automatically for model calls and quota queries. The plugin never uploads user keys.",
			"login.start": "Sign in",
			"login.authorizing": "Authorizing...",
			"login.restart": "Sign in again",
			"login.logout": "Sign out",
			"login.loggingOut": "Signing out…",
			"login.logoutConfirm": "Sign out of your OpenDesign account?",
			"login.expired": "Sign-in expired: {msg}",
			"login.denied": "Sign-in denied: {msg}",
			"login.failed": "Sign-in failed: {msg}",
			"usage.quotaFailed": "Quota read failed: {msg}",
			"usage.plan": "Plan: {name}",
			"usage.planDays": "Plan: {name} · renews in {days} days",
			"usage.paygBalance": "API wallet",
			"sw.regionCn": " · China",
			"sw.regionInter": " · International",
			"sw.refresh": "Refresh",
			"sw.loading": "Loading…",
			"sw.failed": "Read failed: {msg}",
			"sw.quotaFailed": "Quota: {msg}",
			"sw.resets": "resets in {time}",
			"sw.lessThanMin": "<1m",
			"sw.usedPct": "{pct}% used",
			"sw.usedPrefix": "Used",
			"sw.usedValue": "{pct}%",
			"sw.rail": "OpenDesign Connect usage",
			"sw.resetLabel": "Reset cards",
			"sw.resetCardDue": "{remaining} until expiry",
			"sw.resetNone": "No reset cards available",
			"sw.resetUse": "Use",
			"sw.resetConfirm": "Use 1 reset card to clear the current usage window? This cannot be undone.",
			"sw.resetUsed": "Reset card used successfully",
			"sw.resetFailed": "Reset card failed: {msg}",
			"sw.resetCardsFailed": "Reset cards read failed: {msg}"
		};

		const API = {
			info: "/dsh-opendesign-connect/models-info",
			updateModels: "/dsh-opendesign-connect/models-update",
			toggleModel: "/dsh-opendesign-connect/model-toggle",
			config: "/dsh-opendesign-connect/config",
			test: "/dsh-opendesign-connect/test",
			check: "/dsh-opendesign-connect/models-check",
			order: "/dsh-opendesign-connect/model-order",
			usage: "/dsh-opendesign-connect/usage",
			loginStart: "/dsh-opendesign-connect/login/start",
			loginStatus: "/dsh-opendesign-connect/login/status",
			loginCancel: "/dsh-opendesign-connect/login/cancel",
			logout: "/dsh-opendesign-connect/logout",
			resetCards: "/dsh-opendesign-connect/reset-cards",
			resetUse: "/dsh-opendesign-connect/reset-cards/use"
		};

		// ── shared live signals between card and sidebar widget ──
		/** @type {boolean|null} */
		let usageEnabledSignal = null;
		const usageEnabledListeners = new Set();
		function announceUsageEnabled(value) {
			usageEnabledSignal = value === true;
			for (const listener of usageEnabledListeners) listener(usageEnabledSignal);
		}
		const usageRefreshListeners = new Set();
		function announceUsageRefresh() {
			for (const listener of usageRefreshListeners) listener();
		}
		const usageRegionRefreshListeners = { cn: new Set(), inter: new Set() };
		function announceUsageRefreshFor(region) {
			const listeners = usageRegionRefreshListeners[region];
			if (listeners === undefined) return;
			for (const listener of listeners) listener();
		}
		const usageVisibilityListeners = new Set();
		function announceUsageVisibility(region, showUsage) {
			for (const listener of usageVisibilityListeners) listener(region, showUsage);
		}

		// ── styles (injected once so collapsed sidebar rail also gets styles) ──
		const CSS_ID = "dsh-opendesign-connect/card.css";
		const CSS_TEXT = [
			// @dsh-card-css-start — hand-maintained styles using DSH theme tokens
			".odg-card{margin:0;padding:4px 0;list-style:none;display:flex;flex-direction:column;gap:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;box-sizing:border-box;min-width:0}",
			".odg-badge{display:inline-flex;align-items:center;box-sizing:border-box;min-height:18px;padding:1px 6px;border-radius:6px;font-size:12px;font-weight:400;line-height:18px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);white-space:nowrap}",
			".odg-badge.odg-disabled{color:#4b5563}",
			".odg-section{display:flex;flex-direction:column;gap:8px;margin-top:18px;padding-top:18px;border-top:1px solid var(--dsw-alias-border-l2);min-width:0}",
			".odg-section-first{margin-top:0;padding-top:0;border-top:none}",
			".odg-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0}",
			".odg-station-head-right{flex:0 1 auto;display:flex;align-items:center;justify-content:flex-end;gap:8px;min-width:0;margin-left:auto}",
			".odg-station-msg{flex:0 1 auto;min-width:0;max-width:100%;text-align:right;font-size:12px;line-height:18px;font-weight:400;overflow-wrap:anywhere}",
			".odg-station-msg.odg-loading{color:var(--dsw-alias-label-tertiary)}",
			".odg-section-title{margin:0;font-size:16px;line-height:24px;font-weight:600;letter-spacing:.01em;color:var(--dsw-alias-label-primary)}",
			".odg-label{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}",
			".odg-hint{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}",
			".odg-skeleton{display:flex;flex-direction:column;gap:8px;min-width:0}",
			".odg-skeleton-toolbar{height:32px;border-radius:8px;background:var(--dsw-alias-interactive-bg-hover);opacity:.55}",
			".odg-skeleton-row{height:28px;border-radius:6px;background:var(--dsw-alias-interactive-bg-hover);opacity:.45}",
			".odg-skeleton-panel{height:96px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-interactive-bg-hover);opacity:.45}",
			".odg-ok{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-label-primary))}",
			".odg-err{color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary))}",
			".odg-warn{color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,var(--dsw-alias-state-warning-primary,#c98a00)) 55%,var(--dsw-alias-label-primary))}",
			".odg-col{display:flex;flex-direction:column;gap:8px;min-width:0}",
			".odg-field-group{flex:1 1 220px;min-width:min(180px,100%);max-width:100%;display:flex;flex-direction:column;gap:4px;box-sizing:border-box}",
			".odg-connection-grid{display:grid;grid-template-columns:minmax(0,1fr) 172px max-content;align-items:end;gap:8px;min-width:0}",
			".odg-connection-gateway{min-width:0}",
			".odg-connection-protocol{grid-column:2;grid-row:1;width:100%;min-width:0;max-width:100%}",
			".odg-connection-actions{grid-column:3;grid-row:1;display:flex;align-items:flex-end;justify-content:flex-end;gap:8px;flex-wrap:nowrap;min-width:0}",
			".odg-field{flex:1 1 180px;min-width:min(180px,100%);max-width:100%;box-sizing:border-box;height:32px;padding:0 10px;font:inherit;font-size:13px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}",
			".odg-field-group>.odg-field{flex:0 0 auto;width:100%;min-width:0}",
			".odg-select-wrap{position:relative;display:flex;align-items:center;flex:1 1 180px;min-width:min(180px,100%);max-width:100%}",
			".odg-field-group>.odg-select-wrap{flex:0 0 auto;width:100%}",
			".odg-select-wrap>.odg-field{appearance:none;-webkit-appearance:none;width:100%;min-width:0;padding-right:32px;padding-top:0;padding-bottom:0;line-height:30px;cursor:pointer}",
			".odg-select-wrap>.odg-field:disabled{cursor:default}",
			".odg-select-wrap::after{content:\"\";position:absolute;right:12px;top:50%;width:6px;height:6px;border-right:1.5px solid var(--dsw-alias-label-secondary);border-bottom:1.5px solid var(--dsw-alias-label-secondary);transform:translateY(-65%) rotate(45deg);pointer-events:none}",
			".odg-field:disabled{opacity:.5}",
			".odg-field:focus-visible,.odg-btn:focus-visible{outline:2px solid var(--dsw-alias-button-primary-fill);outline-offset:2px}",
			".odg-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:32px;font:inherit;cursor:pointer;border-radius:16px;padding:0 14px;font-size:13px;font-weight:400;line-height:17px;text-align:center;border:1px solid rgba(0,0,0,.16);color:#1f2328;background:#fff;text-decoration:none}",
			".odg-btn-label-stack{display:inline-grid;align-items:center;justify-items:center;min-width:0}",
			".odg-btn-label{grid-area:1/1;white-space:nowrap}",
			".odg-btn-label-ghost{visibility:hidden;pointer-events:none}",
			".odg-btn:hover:not(:disabled){background:#f3f4f6}",
			".odg-btn:disabled{opacity:.5;cursor:default}",
			".odg-primary{background:#fff;color:#1f2328;border-color:rgba(0,0,0,.16)}",
			".odg-primary:hover:not(:disabled){background:#f3f4f6;color:#1f2328}",
			".odg-usage-toggle-label{font-size:13px;line-height:17px;color:var(--dsw-alias-label-primary);font-weight:400}",
			".odg-usage-head-toggle{display:flex;align-items:center;gap:8px;margin-left:auto}",
			".odg-station-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0;padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-interactive-bg-hover) 50%,transparent)}",
			".odg-station-toggle{display:flex;align-items:center;gap:8px;min-width:0;margin-right:auto}",
			".odg-station-right{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;min-width:0;margin-left:auto}",
			".odg-station-block{display:flex;flex-direction:column;gap:8px;min-width:0;padding:10px 12px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-interactive-bg-hover) 50%,transparent)}",
			".odg-station-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}",
			".odg-station-name{font-size:13px;line-height:17px;color:var(--dsw-alias-label-primary);font-weight:600}",
			".odg-model-actions{display:grid;grid-template-columns:minmax(0,1fr) max-content;align-items:center;gap:8px;min-width:0}",
			".odg-model-search{width:100%;min-width:0;max-width:none}",
			".odg-model-buttons{grid-column:2;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:nowrap;min-width:0}",
			".odg-list{display:flex;flex-direction:column;gap:2px;margin:0;padding:4px;list-style:none;max-height:440px;overflow-y:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;box-sizing:border-box}",
			".odg-model-item{display:flex;flex-direction:column;gap:6px;min-width:0;height:34px;padding:2px;box-sizing:border-box}",
			".odg-model-row{display:flex;align-items:center;gap:8px;min-width:0;height:30px;padding:5px 6px;border-radius:6px;box-sizing:border-box}",
			".odg-model-row:hover{background:var(--dsw-alias-interactive-bg-hover)}",
			".odg-model-row-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex:none;margin-left:auto}",
			".odg-model-row .odg-cand-name{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
			".odg-model-summary-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}",
			".odg-model-summary{flex:1 1 auto;min-width:0}",
			".odg-model-summary-row>.odg-btn{box-sizing:border-box;flex:none;width:82px;padding:0;text-align:center;white-space:nowrap}",
			".odg-model-summary-item{white-space:nowrap}",
			".odg-api-mult{display:inline-flex;align-items:center;box-sizing:border-box;min-height:18px;padding:1px 6px;border-radius:6px;font-size:12px;line-height:18px;font-weight:400;color:#2563eb;background:var(--dsw-alias-interactive-bg-hover);white-space:nowrap}",
			".odg-switch{position:relative;flex:none;width:34px;height:20px;padding:0;border-radius:10px;border:1px solid rgba(0,0,0,.2);background:#fff;cursor:pointer;transition:background-color .15s,border-color .15s}",
			".odg-switch::after{content:\"\";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#9ca3af;transition:transform .15s,background-color .15s}",
			".odg-switch[aria-checked=\"true\"]{background:#000;border-color:#000}",
			".odg-switch[aria-checked=\"true\"]::after{transform:translateX(14px);background:#fff}",
			".odg-switch:focus-visible{outline:2px solid var(--dsw-alias-button-primary-fill);outline-offset:2px}",
			".odg-btn-compact{min-height:26px;padding:0 10px;border-radius:13px;font-size:12px;line-height:18px}",
			".odg-model-row-actions .odg-btn-compact{min-height:20px;height:20px;padding:0 8px;border-radius:10px}",
			".odg-effort-menu{position:fixed;z-index:1000;width:220px;display:flex;flex-direction:column;gap:2px;padding:6px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);box-shadow:var(--dsw-shadow-lv3,0 8px 24px rgba(0,0,0,.18));color:var(--dsw-alias-label-primary);font-size:13px;line-height:17px}",
			".odg-effort-menu-title{padding:2px 6px 4px;margin-bottom:2px;border-bottom:1px solid var(--dsw-alias-border-l2);font-size:13px;line-height:17px;color:var(--dsw-alias-label-secondary)}",
			".odg-effort-option{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 6px;border-radius:6px;white-space:nowrap}",
			".odg-effort-option:hover{background:var(--dsw-alias-interactive-bg-hover)}",
			".odg-effort-choice{display:flex;align-items:center;gap:8px;min-width:0;cursor:pointer}",
			".odg-effort-choice input{flex:none;margin:0}",
			".odg-effort-default{display:flex;align-items:center;gap:4px;flex:none}",
			".odg-effort-default-switch{margin:0}",
			".odg-effort-default-label{flex:none;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary)}",
			".odg-cand-name{font-size:13px;line-height:17px;color:var(--dsw-alias-label-primary);font-weight:400;overflow-wrap:anywhere}",
			".odg-usage-plain{display:flex;flex-direction:column;gap:6px;min-width:0}",
			".odg-usage-stack{display:flex;flex-direction:column;gap:6px;min-width:0}",
			".odg-usage-stack .odg-usage-plan,.odg-usage-stack .odgw-row-label,.odg-usage-stack .odgw-barline,.odg-usage-stack .odgw-resets-line,.odg-usage-stack .odg-reset-row{min-height:20px;align-items:center}",
			".odg-usage-stack .odgw-resets{gap:6px;margin-top:0}",
			".odg-model-summary-row>.odg-btn,.odg-usage-stack .odg-btn-compact{min-height:20px;height:20px;border-radius:10px}",
			".odg-usage-plan{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0}",
			".odg-usage-plan-name{font-size:13px;line-height:17px;color:var(--dsw-alias-label-primary);font-weight:600;min-width:0;overflow-wrap:anywhere}",
			".odg-usage-plan-right{display:flex;align-items:center;gap:8px;flex:none;margin-left:auto}",
			".odg-usage-plan .odg-btn-compact,.odg-station-block .odgw-resets .odg-btn-compact{box-sizing:border-box;width:61.1px;padding:0;text-align:center}",
			".odg-usage-plain .odgw-row-label{font-size:13px;line-height:17px;font-weight:400}",
			".odg-usage-plain .odgw-row-label.odg-plan-meta>span:first-child{font-size:13px;line-height:17px}",
			".odg-usage-plain .odgw-when{font-size:12px;line-height:18px;font-weight:400}",
			".odg-usage-plain .odgw-used{font-size:13px;line-height:17px;font-weight:400}",
			".odg-station-block .odgw-resets-label{font-size:13px;line-height:17px}",
			".odg-station-block .odgw-resets .odg-hint{font-size:13px;line-height:17px;font-weight:400}",
			".odg-station-block .odg-reset-kind{font-size:12px;line-height:18px;font-weight:400}",
			".odg-station-block .odg-reset-text{font-size:12px;line-height:18px;font-weight:400}",
			".odg-reset-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;min-height:18px}",
			".odg-reset-kind{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;line-height:14px;color:var(--dsw-alias-label-primary);font-weight:400}",
			".odg-reset-meta{flex:none;display:flex;align-items:center;gap:6px;min-width:0}",
			".odg-reset-text{flex:none;white-space:nowrap;font-size:10px;line-height:14px;color:var(--dsw-alias-label-secondary);font-weight:400}",
			".odg-window{display:flex;flex-direction:column;gap:6px;min-width:0}",
			".odg-payg-amount{flex:none;font-weight:400;color:#2563eb;font-variant-numeric:tabular-nums;white-space:nowrap}",
			// @dsh-card-css-end
			// ── sidebar usage widget styles ──
			// @dsh-sidebar-css-start — hand-maintained styles using DSH theme tokens
			".odgw-widget{box-sizing:border-box;width:100%;min-width:0;padding:6px 6px 4px;display:flex;flex-direction:column;gap:4px;border-top:1px solid var(--dsw-alias-border-l2);border-bottom:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);font-size:11px;line-height:15px;font-variant-numeric:tabular-nums}",
			".odgw-widget:hover{background:var(--dsw-alias-interactive-bg-hover)}",
			".odgw-region{display:flex;flex-direction:column;gap:4px;min-width:0}",
			".odgw-region+.odgw-region{padding-top:6px;border-top:1px solid var(--dsw-alias-border-l2)}",
			".odgw-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;min-height:18px;font-size:12px;font-weight:600;line-height:18px}",
			".odgw-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-weight:600}",
			".odgw-refresh{box-sizing:border-box;flex:none;height:18px;cursor:pointer;border:1px solid rgba(0,0,0,.16);border-radius:8px;background:#fff;padding:0 6px;color:#1f2328;font:inherit;font-size:11px;font-weight:400;line-height:16px}",
			".odgw-refresh:hover{background:#f3f4f6;color:#1f2328}",
			".odgw-row{display:flex;flex-direction:column;gap:4px;min-width:0}",
			".odgw-row-label{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;min-height:18px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary)}",
			".odgw-row-label>:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400}",
			".odgw-row-label.odg-payg-row>span:first-child,.odgw-row-label.odg-plan-meta>span:first-child{font-weight:600;color:var(--dsw-alias-label-primary)}",
			".odgw-row-label.odg-plan-meta>span:first-child{font-size:11px;line-height:15px}",
			".odgw-barline{display:flex;align-items:center;gap:6px;min-width:0;min-height:18px}",
			".odgw-track{flex:1 1 auto;min-width:0;box-sizing:border-box;height:5px;border-radius:3px;background:var(--dsw-alias-border-l2);overflow:hidden}",
			".odgw-fill{display:block;height:100%;border-radius:3px;background:#22c55e;transition:width .4s ease}",
			".odgw-fill.warn{background:#f59e0b}",
			".odgw-fill.crit{background:#ef4444}",
			".odgw-when{flex:none;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:10px;line-height:14px}",
			".odgw-used{flex:none;display:flex;align-items:center;transform:translateX(-1px);white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:10px;line-height:14px;font-weight:400;font-variant-numeric:tabular-nums}",
			".odgw-used-prefix{flex:none}",
			".odgw-used-value{flex:none;width:2.7em;text-align:right}",
			".odgw-spinner{display:inline-block;width:12px;height:12px;box-sizing:border-box;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-label-secondary);border-radius:50%;animation:odgw-spin .8s linear infinite;vertical-align:middle}",
			"@keyframes odgw-spin{to{transform:rotate(360deg)}}",
			".odgw-err{color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".odgw-note{color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".odgw-rail{box-sizing:border-box;width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:8px;font-size:10px;font-weight:400;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover);font-variant-numeric:tabular-nums;cursor:default}",
			".odgw-rail.warn{color:#f59e0b}",
			".odgw-rail.crit{color:#ef4444}",
			".odgw-refresh:focus-visible{outline:2px solid var(--dsw-alias-button-primary-fill);outline-offset:2px}",
			".odgw-head .odgw-refresh,.odgw-resets .odgw-resets-use{box-sizing:border-box;width:47px;padding-left:0;padding-right:0;text-align:center}",
			".odgw-ok{color:var(--dsw-alias-state-success-primary);font-size:10px;line-height:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
			".odgw-resets{display:flex;flex-direction:column;gap:4px;margin-top:0;min-width:0}",
			".odgw-resets-line{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:18px;font-size:11px;line-height:15px;min-width:0}",
			".odgw-resets-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;line-height:15px;color:var(--dsw-alias-label-primary);font-weight:600}",
			".odgw-resets-use{box-sizing:border-box;flex:none;height:18px;cursor:pointer;border:1px solid rgba(0,0,0,.16);border-radius:8px;background:#fff;padding:0 6px;color:#1f2328;font:inherit;font-size:11px;font-weight:400;line-height:16px}",
			".odgw-resets-use:hover:not(:disabled){background:#f3f4f6;color:#1f2328}",
			".odgw-resets-use:disabled{opacity:.45;cursor:default}",
			".odgw-resets-use:focus-visible{outline:2px solid var(--dsw-alias-button-primary-fill);outline-offset:2px}",
			// @dsh-sidebar-css-end
		].join("\n");

		/** JSON request helper that never throws on a non-2xx or unparsable body. */
		function requestJson(url, init) {
			return fetch(url, { cache: "no-store", ...init }).then((res) => res.json().catch(() => null).then((json) => ({ res, json }))).catch((error) => ({ res: { ok: false, status: 0 }, json: { ok: false, error: String((error && error.message) || error) } }));
		}

		function errorTextOf(res, json) {
			if (json && typeof json.error === "string" && json.error.length > 0) return json.error;
			if (res && typeof res.status === "number" && res.status > 0) return "HTTP " + res.status;
			return "unknown error";
		}

		function fmtMoney(value, currency) {
			if (typeof value !== "number" || !Number.isFinite(value)) return "";
			const symbol = currency === "CNY" ? "¥" : "$";
			return symbol + value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
		}

		function paygBalanceOf(quota, region) {
			const wallet = quota !== null && typeof quota === "object" && quota.wallet !== null && typeof quota.wallet === "object" ? quota.wallet : {};
			const num = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
			const usd = num(wallet.balanceUsd);
			const cny = num(wallet.balanceCny);
			const amount = region === "cn" ? (cny ?? usd) : (usd ?? cny);
			return { amount, currency: region === "cn" ? "CNY" : "USD" };
		}

		function hasPaygWallet(quota) {
			const wallet = quota !== null && typeof quota === "object" && quota.wallet !== null && typeof quota.wallet === "object" ? quota.wallet : null;
			if (wallet === null) return false;
			return (typeof wallet.balanceUsd === "number" && Number.isFinite(wallet.balanceUsd)) || (typeof wallet.balanceCny === "number" && Number.isFinite(wallet.balanceCny));
		}

		function interpolate(template, values) {
			return String(template).replace(/\{(\w+)\}/g, (_, key) => values[key] === undefined ? "" : String(values[key]));
		}

		// Some gateway models are offered under both a floating id and one or
		// more dated snapshot ids (for example `deepseek-v4.1-flash` and
		// `deepseek-v4.1-flash-1214`). Keep every version selectable; when a
		// family or display name appears more than once, use the full id as the
		// row label so versions stay distinguishable without any tags.
		const DATED_SNAPSHOT_SUFFIX = /[-_](?:(?:20)?\d{2})?(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/;
		function datedSnapshotBase(id) {
			if (typeof id !== "string") return null;
			const trimmed = id.trim();
			return DATED_SNAPSHOT_SUFFIX.test(trimmed) ? trimmed.replace(DATED_SNAPSHOT_SUFFIX, "") : null;
		}
		function snapshotFamilyKey(row) {
			if (row === null || typeof row !== "object" || typeof row.id !== "string" || row.id.length === 0) return "";
			const base = datedSnapshotBase(row.id) ?? row.id.trim();
			return base.toLowerCase().replace(/[^a-z0-9]/g, "");
		}

		/** Compact countdown: "12h 5m", "3d 2h", "8m", or localized "<1m". */
		function fmtDuration(ms, t) {
			if (ms <= 60000) return typeof t === "function" ? t("sw.lessThanMin") : "<1m";
			const minutes = Math.ceil(ms / 60000);
			const days = Math.floor(minutes / 1440);
			const hours = Math.floor((minutes % 1440) / 60);
			const mins = minutes % 60;
			if (days > 0) return days + "d " + hours + "h " + mins + "m";
			if (hours > 0) return hours + "h " + mins + "m";
			return mins + "m";
		}

		/** Remaining time for a reset card, always shown in days, hours and minutes. */
		function fmtRemaining(ms) {
			const total = Math.max(0, Math.ceil(ms / 60000));
			const days = Math.floor(total / 1440);
			const hours = Math.floor((total % 1440) / 60);
			const mins = total % 60;
			return days + "d " + hours + "h " + mins + "m";
		}

		function codingPlanLabelOf(plan) {
			const name = plan !== null && typeof plan === "object" && typeof plan.name === "string" && plan.name.length > 0 ? plan.name : "OpenDesign Coding Plan";
			return name.replace(/^OpenDesign\s+/, "");
		}

		function planDueOf(plan, t, now = Date.now()) {
			if (plan === null || typeof plan !== "object") return "";
			if (typeof plan.currentPeriodEnd === "number" && plan.currentPeriodEnd > 0) return fmtDuration(plan.currentPeriodEnd - now, t);
			if (typeof plan.daysLeft === "number") return fmtDuration(plan.daysLeft * 86400000, t);
			return "";
		}

		function resetCardText(card, t, now = Date.now()) {
			const expiresAt = card !== null && typeof card === "object" && typeof card.expiresAt === "number" ? card.expiresAt : null;
			const remaining = expiresAt !== null ? fmtRemaining(expiresAt - now) : "—";
			return interpolate(t("sw.resetCardDue"), { remaining });
		}

		function countdownContent(t, template, value, loading) {
			if (!loading) return template.replace("{remaining}", value).replace("{time}", value);
			const token = template.includes("{remaining}") ? "{remaining}" : "{time}";
			const at = template.indexOf(token);
			if (at < 0) return template;
			return h("span", { className: "odg-countdown" }, [
				template.slice(0, at),
				h("span", { key: "spinner", className: "odgw-spinner", "aria-label": t("loading") }),
				template.slice(at + token.length)
			]);
		}

		function resetCardDueContent(card, t, now, loading) {
			const expiresAt = card !== null && typeof card === "object" && typeof card.expiresAt === "number" ? card.expiresAt : null;
			const remaining = expiresAt !== null ? fmtRemaining(expiresAt - now) : "—";
			return countdownContent(t, t("sw.resetCardDue"), remaining, loading && expiresAt !== null);
		}

		function usageTone(percent) {
			if (percent >= 85) return "crit";
			if (percent >= 70) return "warn";
			return "ok";
		}

		/** Used percentage for quota bars: accepts `usedPercent` or derives it from remaining `percent`. */
		function usedPercentOf(window) {
			if (window === null || typeof window !== "object") return 0;
			const direct = Number(window.usedPercent);
			const value = Number.isFinite(direct) && window.usedPercent !== undefined && window.usedPercent !== null
				? direct
				: Number.isFinite(Number(window.percent)) && window.percent !== undefined && window.percent !== null
					? 100 - Number(window.percent)
					: 0;
			return Math.max(0, Math.min(100, value));
		}

		// Keep config and login state across settings-page visits so the card can
		// render immediately while the host refreshes in the background.
		const cardCache = { config: null, loginState: null };

		function skeletonBlock(key, rows) {
			return h("div", { key, className: "odg-skeleton", "aria-hidden": true }, [
				h("div", { key: "bar", className: "odg-skeleton-toolbar" }),
				...Array.from({ length: rows }, (_, index) => h("div", { key: "row-" + index, className: "odg-skeleton-row" }))
			]);
		}

		// ── sidebar footer usage widget ───────────────────────────────────
		const SIDEBAR_REGIONS = ["cn", "inter"];
		const emptySidebarRegion = () => ({ data: null, error: null, loading: false, refreshing: false, cards: null, confirmResetId: null, resetting: false, resetNote: null });

		function SidebarUsage(props) {
			const t = (props && props.t) || ((key) => key);
			const [sections, setSections] = react.useState(() => ({ cn: emptySidebarRegion(), inter: emptySidebarRegion() }));
			const seqRef = react.useRef({ cn: 0, inter: 0 });
			const [enabled, setEnabled] = react.useState(usageEnabledSignal);
			const [now, setNow] = react.useState(() => Date.now());

			const setSection = (region, patch) => setSections((current) => ({ ...current, [region]: { ...current[region], ...patch } }));

			const loadRegion = react.useCallback(async (region, force) => {
				const seq = ++seqRef.current[region];
				setNow(Date.now());
				// Only the very first load shows a loading state. Background refreshes
				// keep the existing section mounted and visually unchanged so that only
				// the countdown, usage-bar color/width and percentage update in place.
				setSections((current) => {
					const next = { ...current[region] };
					let changed = false;
					if (next.data === null && !next.loading) {
						next.loading = true;
						changed = true;
					}
					if (!next.refreshing) {
						next.refreshing = true;
						changed = true;
					}
					return changed ? { ...current, [region]: next } : current;
				});
				try {
					const res = await fetch(API.usage + "?region=" + region + (force ? "&force=1" : ""), { cache: "no-store" });
					const json = await res.json().catch(() => null);
					if (seq !== seqRef.current[region]) return;
					if (!res.ok || json === null || json.ok !== true || json.region !== region) {
						const mismatch = json !== null && typeof json === "object" && json.ok === true;
						setSections((current) => ({
							...current,
							[region]: {
								...current[region],
								loading: false,
								refreshing: false,
								error: mismatch ? "region mismatch" : errorTextOf(res, json),
								...(mismatch ? { data: null, cards: null, confirmResetId: null, resetNote: null } : {})
							}
						}));
						return;
					}
					if (json.enabled === false || json.signedIn === false || json.showUsage === false) {
						setSections((current) => ({ ...current, [region]: { ...current[region], data: json, error: null, loading: false, refreshing: false, cards: null, confirmResetId: null, resetNote: null } }));
						return;
					}
					const cardsRes = await fetch(API.resetCards + "?region=" + region, { cache: "no-store" });
					const cardsJson = await cardsRes.json().catch(() => null);
					if (seq !== seqRef.current[region]) return;
					setSections((current) => ({
						...current,
						[region]: {
							...current[region],
							data: json,
							error: null,
							loading: false,
							refreshing: false,
							cards: cardsJson === null ? current[region].cards : (cardsJson.region === region ? cardsJson : null)
						}
					}));
				} catch (e) {
					if (seq !== seqRef.current[region]) return;
					setSections((current) => ({ ...current, [region]: { ...current[region], loading: false, refreshing: false, error: String((e && e.message) || e) } }));
				} finally {
					if (seq === seqRef.current[region]) setNow(Date.now());
				}
			}, []);

			react.useEffect(() => {
				const onToggle = (value) => {
					setEnabled(value);
					if (value !== true) {
						for (const region of SIDEBAR_REGIONS) {
							setSections((current) => ({
								...current,
								[region]: { ...current[region], confirmResetId: null, resetNote: null }
							}));
						}
					}
				};
				const onRefresh = () => {
					if (usageEnabledSignal === false) return;
					for (const region of SIDEBAR_REGIONS) void loadRegion(region, true);
				};
				usageEnabledListeners.add(onToggle);
				usageRefreshListeners.add(onRefresh);
				return () => {
					usageEnabledListeners.delete(onToggle);
					usageRefreshListeners.delete(onRefresh);
				};
			}, [loadRegion]);

			react.useEffect(() => {
				if (enabled === false) return undefined;
				let alive = true;
				const isVisible = () => typeof document === "undefined" || document.visibilityState !== "hidden";
				const refreshAll = (force) => {
					if (!alive || !isVisible()) return;
					for (const region of SIDEBAR_REGIONS) void loadRegion(region, force);
				};
				refreshAll(false);
				const timer = setInterval(() => refreshAll(false), 60000);
				const onVisible = () => refreshAll(false);
				const regionListeners = [];
				for (const region of SIDEBAR_REGIONS) {
					const listener = () => { if (alive) void loadRegion(region, true); };
					usageRegionRefreshListeners[region].add(listener);
					regionListeners.push([region, listener]);
				}
				const onVisibility = (region, showUsage) => {
					setSections((current) => {
						const section = current[region];
						if (section === undefined || section.data === null || section.data.showUsage === showUsage) return current;
						return { ...current, [region]: { ...section, data: { ...section.data, showUsage } } };
					});
				};
				usageVisibilityListeners.add(onVisibility);
				if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
					document.addEventListener("visibilitychange", onVisible);
				}
				return () => {
					alive = false;
					for (const region of SIDEBAR_REGIONS) seqRef.current[region] += 1;
					for (const [region, listener] of regionListeners) usageRegionRefreshListeners[region].delete(listener);
					usageVisibilityListeners.delete(onVisibility);
					clearInterval(timer);
					if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
						document.removeEventListener("visibilitychange", onVisible);
					}
				};
			}, [enabled, loadRegion]);

			react.useEffect(() => {
				const timers = [];
				for (const region of SIDEBAR_REGIONS) {
					const note = sections[region].resetNote;
					if (note === null || note.kind !== "ok") continue;
					const timer = setTimeout(() => {
						setSections((current) => current[region].resetNote === note
							? { ...current, [region]: { ...current[region], resetNote: null } }
							: current);
					}, 5000);
					timers.push(timer);
				}
				return () => {
					for (const timer of timers) clearTimeout(timer);
				};
			}, [sections.cn.resetNote, sections.inter.resetNote]);

			const useResetCard = async (region, cardId) => {
				setSection(region, { resetting: true, resetNote: null });
				const { res, json } = await requestJson(API.resetUse, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cardId, region }) });
				setSection(region, { resetting: false });
				if (res.status === 0 || !json || json.ok !== true) {
					setSection(region, { resetNote: { kind: "err", text: interpolate(t("sw.resetFailed"), { msg: errorTextOf(res, json) }) } });
					return;
				}
				setSection(region, { confirmResetId: null });
				setSection(region, { resetNote: { kind: "ok", text: t("sw.resetUsed") } });
				announceUsageRefreshFor(region);
			};

			if (enabled === false) return h("span", { style: { display: "none" } });
			const visibleRegions = SIDEBAR_REGIONS.filter((region) => sections[region].data !== null && sections[region].data.region === region && sections[region].data.enabled !== false && sections[region].data.signedIn === true && sections[region].data.showUsage !== false);
			const anyLoading = SIDEBAR_REGIONS.some((region) => sections[region].loading);
			if (visibleRegions.length === 0) {
				if (!anyLoading) return h("span", { style: { display: "none" } });
				return h("div", { className: "odgw-widget" }, [
					h("div", { key: "loading", className: "odgw-note" }, t("sw.loading"))
				]);
			}

			// Collapsed rail: one badge across all bound service stations.
			if (!props || props.wide !== true) {
				let badge = "OD";
				let tip = t("sw.rail");
				let cls = "odgw-rail";
				let highestUsed = -1;
				const tips = [];
				for (const region of visibleRegions) {
					const quota = sections[region].data.quota;
					const windows = quota !== null && typeof quota === "object" && quota.ok === true && Array.isArray(quota.windows) ? quota.windows : [];
					const regionName = t(region === "cn" ? "region.cn" : "region.inter");
					for (const window of windows) {
						const used = usedPercentOf(window);
						if (used > highestUsed) highestUsed = used;
						tips.push(regionName + " " + (window.label || window.id) + " " + interpolate(t("sw.usedPct"), { pct: Math.round(used) }));
					}
				}
				if (highestUsed >= 0) {
					badge = Math.round(highestUsed) + "%";
					tip += " · " + tips.join(" · ");
					if (highestUsed >= 85) cls += " crit";
					else if (highestUsed >= 70) cls += " warn";
				} else {
					tip += " · " + visibleRegions.map((region) => t(region === "cn" ? "region.cn" : "region.inter")).join(" / ");
				}
				return h("div", { className: cls, title: tip, "aria-label": tip }, badge);
			}

			const renderRegion = (region) => {
				const section = sections[region];
				const data = section.data;
				if (data === null || data.signedIn !== true) return null;
				const quota = data.quota !== null && typeof data.quota === "object" ? data.quota : null;
				const windows = quota !== null && quota.ok === true && Array.isArray(quota.windows) ? [...quota.windows] : [];
				windows.sort((left, right) => (left.durationSeconds ?? 0) - (right.durationSeconds ?? 0));
				const errorText = section.error === null ? null : interpolate(t("sw.failed"), { msg: section.error });
				const regionLabel = t(region === "cn" ? "sw.regionCn" : "sw.regionInter");
				const hasWindows = windows.length > 0;
				const showWallet = quota !== null && hasPaygWallet(quota);
				const titleText = "OpenDesign" + regionLabel;
				const rows = [];
				if (showWallet) {
					const balance = paygBalanceOf(quota, region);
					rows.push(h("div", { key: "payg", className: "odgw-row-label odg-payg-row" }, [
						h("span", { key: "name" }, t("usage.paygBalance")),
						h("span", { key: "amount", className: "odg-payg-amount" }, section.refreshing
							? h("span", { className: "odgw-spinner", "aria-label": t("loading") })
							: fmtMoney(balance.amount, balance.currency))
					]));
				}
				if (hasWindows) {
					const planObj = quota.plan !== null && typeof quota.plan === "object" ? quota.plan : null;
					const due = planDueOf(planObj, t, now);
					rows.push(h("div", { key: "plan-meta", className: "odgw-row-label odg-plan-meta" }, [
						h("span", { key: "name" }, codingPlanLabelOf(planObj)),
						due.length > 0
							? h("span", { key: "due", className: "odgw-when" }, countdownContent(t, t("sw.resetCardDue"), due, section.refreshing))
							: null
					]));
				}
				for (const window of windows) {
					const pct = usedPercentOf(window);
					const pctRounded = Math.round(pct);
					const tone = usageTone(pct);
					const fill = "odgw-fill" + (tone === "ok" ? "" : " " + tone);
					const winLabel = window.label || window.id;
					rows.push(h("div", { key: "w-" + window.id, className: "odgw-row" }, [
						h("div", { key: "label", className: "odgw-row-label" }, [
							h("span", { key: "name" }, winLabel),
							typeof window.resetAt === "number" && window.resetAt > 0
								? h("span", { key: "when", className: "odgw-when" }, countdownContent(t, t("sw.resets"), fmtDuration(window.resetAt - now, t), section.refreshing))
								: null
						]),
						h("div", { key: "barline", className: "odgw-barline" }, [
							h("div", {
								key: "track",
								className: "odgw-track",
								role: "progressbar",
								"aria-label": winLabel,
								"aria-valuemin": 0,
								"aria-valuemax": 100,
								"aria-valuenow": pctRounded
							}, h("span", { className: fill, style: { width: pct + "%" } })),
							h("span", { key: "pct", className: "odgw-used" }, [
								h("span", { key: "prefix", className: "odgw-used-prefix" }, t("sw.usedPrefix")),
								h("span", { key: "value", className: "odgw-used-value" }, section.refreshing
									? h("span", { className: "odgw-spinner", "aria-label": t("loading") })
									: interpolate(t("sw.usedValue"), { pct: pctRounded }))
							])
						])
					]));
				}
				const resetBlock = (() => {
					if (!hasWindows) return null;
					if (section.cards === null) return null;
					if (section.cards.ok !== true) {
						return h("div", { key: "resets", className: "odgw-resets" }, [
							h("div", { key: "line", className: "odgw-resets-line" }, [
								h("span", { key: "label", className: "odgw-resets-label" }, t("sw.resetLabel")),
								h("span", { key: "err", className: "odgw-err", title: String(section.cards.error || "") }, interpolate(t("sw.resetCardsFailed"), { msg: String(section.cards.error || "unknown error") }))
							])
						]);
					}
					const list = Array.isArray(section.cards.cards) ? section.cards.cards : [];
					const children = [
						h("div", { key: "line", className: "odgw-resets-line" }, [
							h("span", { key: "label", className: "odgw-resets-label" }, t("sw.resetLabel"))
						])
					];
					if (list.length === 0) {
						children.push(h("div", { key: "none", className: "odgw-note" }, t("sw.resetNone")));
					}
					for (const card of list) {
						children.push(h("div", { key: "card-" + card.id, className: "odg-reset-row" }, [
							h("span", { key: "kind", className: "odg-reset-kind" }, card.label || t("sw.resetLabel")),
							h("div", { key: "meta", className: "odg-reset-meta" }, [
								h("span", { key: "text", className: "odg-reset-text" }, resetCardDueContent(card, t, now, section.refreshing)),
								h("button", {
									key: "use",
									type: "button",
									className: "odgw-resets-use",
									disabled: section.resetting,
									onClick: () => {
										if (typeof window !== "undefined" && typeof window.confirm === "function" && !window.confirm(t("sw.resetConfirm"))) return;
										void useResetCard(region, card.id);
									}
									}, t("sw.resetUse"))
							])
						]));
					}
					if (section.resetNote !== null) {
						children.push(h("div", {
							key: "note",
							className: section.resetNote.kind === "ok" ? "odgw-ok" : "odgw-err",
							title: section.resetNote.text,
							"aria-live": "polite"
						}, section.resetNote.text));
					}
					return h("div", { key: "resets", className: "odgw-resets" }, children);
				})();

				return h("div", { key: region, className: "odgw-region", "data-region": region }, [
					h("div", { key: "head", className: "odgw-head" }, [
						h("b", { key: "title", className: "odgw-title" }, titleText),
						h("button", {
							key: "refresh",
							type: "button",
							className: "odgw-refresh",
							title: t("sw.refresh"),
							"aria-label": t("sw.refresh"),
							"aria-busy": section.loading,
									onClick: () => {
										announceUsageRefreshFor(region);
									}
						}, t("sw.refresh"))
					]),
					errorText === null ? null : h("div", { key: "error", className: "odgw-err", title: errorText, "aria-live": "polite" }, errorText),
					...rows,
					quota !== null && quota.ok !== true && quota.error
						? h("div", { key: "quota-err", className: "odgw-err", title: String(quota.error), "aria-live": "polite" }, interpolate(t("sw.quotaFailed"), { msg: String(quota.error) }))
						: null,
					resetBlock
				]);
			};

			return h("div", { className: "odgw-widget" }, visibleRegions.map(renderRegion));
		}
		// ── dual-station settings panels ─────────────────────────────────
		function stationLabelOf(t, region) {
			return t(region === "cn" ? "region.cn" : "region.inter");
		}

		function stableButtonLabel(text, variants) {
			const labels = Array.from(new Set([text, ...variants]));
			return h("span", { className: "odg-btn-label-stack" }, labels.map((label) => h("span", {
				key: label,
				className: "odg-btn-label" + (label === text ? "" : " odg-btn-label-ghost"),
				"aria-hidden": label === text ? undefined : "true"
			}, label)));
		}

		const MESSAGE_SECTIONS = ["account", "connection", "models", "usage"];
		function messageSlotKey(section, region) {
			return section + ":" + region;
		}
		function emptyMessageMap(value) {
			const map = {};
			for (const section of MESSAGE_SECTIONS) {
				for (const region of SIDEBAR_REGIONS) {
					map[messageSlotKey(section, region)] = value === undefined ? null : value;
				}
			}
			return map;
		}

		function stationShowUsageOf(config, region) {
			if (config === null || typeof config !== "object") return true;
			return (region === "cn" ? config.cnShowUsage : config.interShowUsage) !== false;
		}

		function stationBadgeText(t, region, text) {
			return text;
		}

		function modelSummarySegment(t, key, template, count, loading) {
			const placeholder = template.indexOf("{n}");
			const prefix = placeholder >= 0 ? template.slice(0, placeholder) : template;
			const suffix = placeholder >= 0 ? template.slice(placeholder + 3) : "";
			return h("span", { key, className: "odg-model-summary-item" }, [
				prefix,
				loading
					? h("span", { key: "spinner", className: "odgw-spinner", "aria-label": t("loading") })
					: String(count),
				suffix
			]);
		}

		const MODEL_AVAILABILITY_ORDER = Object.freeze({ available: 0, noResponse: 1, unavailable: 2 });
		function orderedModelCandidates(candidates, checkResults, duplicateFamilyIds) {
			if (candidates.length === 0 || !candidates.some((row) => checkResults[row.id] !== undefined)) return candidates;
			const labelOf = (row) => String(duplicateFamilyIds !== undefined && duplicateFamilyIds.has(row.id) ? row.id : (row.name ?? row.id)).toLowerCase();
			return [...candidates].sort((left, right) => {
				const leftRank = MODEL_AVAILABILITY_ORDER[checkResults[left.id]] ?? 3;
				const rightRank = MODEL_AVAILABILITY_ORDER[checkResults[right.id]] ?? 3;
				if (leftRank !== rightRank) return leftRank - rightRank;
				const leftLabel = labelOf(left);
				const rightLabel = labelOf(right);
				if (leftLabel < rightLabel) return -1;
				if (leftLabel > rightLabel) return 1;
				const leftId = String(left.id);
				const rightId = String(right.id);
				return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
			});
		}
		function duplicateModelFamilyIds(candidates) {
			const snapshotGroups = new Map();
			const nameGroups = new Map();
			for (const row of candidates) {
				const key = snapshotFamilyKey(row);
				if (key.length > 0) {
					const group = snapshotGroups.get(key);
					if (group === undefined) snapshotGroups.set(key, [row]);
					else group.push(row);
				}
				const nameKey = String(row.name ?? row.id ?? "").trim().toLowerCase();
				if (nameKey.length > 0) {
					const group = nameGroups.get(nameKey);
					if (group === undefined) nameGroups.set(nameKey, [row]);
					else group.push(row);
				}
			}
			const duplicate = new Set();
			for (const group of snapshotGroups.values()) {
				if (group.length > 1) for (const row of group) duplicate.add(row.id);
			}
			for (const group of nameGroups.values()) {
				if (group.length > 1) for (const row of group) duplicate.add(row.id);
			}
			return duplicate;
		}
		function modelSelectionMode(candidates, checkResults) {
			const allIds = candidates.map((row) => row.id);
			const enabledIds = new Set(candidates.filter((row) => row.enabled !== false).map((row) => row.id));
			const availableIds = candidates.filter((row) => checkResults[row.id] === "available").map((row) => row.id);
			if (allIds.length > 0 && allIds.every((id) => enabledIds.has(id))) return "none";
			if (availableIds.length > 0 && availableIds.every((id) => enabledIds.has(id))) return "all";
			return "available";
		}
		function modelSelectionTargetIds(candidates, checkResults, mode) {
			if (mode === "none") return [];
			if (mode === "all") return candidates.map((row) => row.id);
			return candidates.filter((row) => checkResults[row.id] === "available").map((row) => row.id);
		}

		function stationAccountBadge(t, region, status) {
			if (status.enabled !== true) return { text: stationBadgeText(t, region, t("status.disabledAccount")), className: "odg-badge odg-disabled" };
			if (status.signedIn && status.keyConfigured) return { text: stationBadgeText(t, region, t("key.configured")), className: "odg-badge odg-ok" };
			if (status.signedIn || status.keyConfigured) return { text: stationBadgeText(t, region, t("key.unavailable")), className: "odg-badge odg-warn" };
			return { text: stationBadgeText(t, region, t("key.notLoggedIn")), className: "odg-badge odg-err" };
		}

		function StationMessage(props) {
			const message = props.message;
			if (message === null || message === undefined) return null;
			const toneClass = message.tone === "ok" ? "odg-ok" : message.tone === "loading" ? "odg-loading" : "odg-err";
			return h("span", {
				key: props.keyName || "msg",
				className: "odg-station-msg " + toneClass,
				role: "status",
				"aria-live": "polite"
			}, h("span", { key: "text" }, message.text));
		}

		function StationHead(props) {
			const badgeNode = props.badge === undefined || props.badge === null
				? null
				: h("span", { key: "badge", className: props.badge.className, role: "status", "aria-live": "polite" }, props.badge.text);
			const rightNode = props.right !== undefined ? props.right : badgeNode;
			const right = props.message
				? h("div", { key: "right", className: "odg-station-head-right" }, [
					h(StationMessage, { key: "msg", message: props.message }),
					rightNode
				])
				: rightNode;
			return h("div", { className: "odg-station-head" }, [
				h("span", { key: "name", className: "odg-station-name" }, stationLabelOf(props.t, props.region)),
				right
			]);
		}

		function StationConnectionPanel(props) {
			const t = props.t;
			const region = props.region;
			const config = props.config;
			const enabled = props.enabled === true;
			const signedIn = props.signedIn === true;
			const keyConfigured = props.keyConfigured === true;
			const ready = enabled && signedIn && keyConfigured;
			const configLoaded = config !== null;
			const fallbackBase = region === "cn" ? "https://api.opendesign.cn/v1" : "https://amr-link.open-design.ai/v1";
			const baseOf = (cfg) => {
				if (cfg === null || cfg === undefined) return "";
				const direct = region === "cn" ? cfg.cnBaseURL : cfg.interBaseURL;
				if (typeof direct === "string" && direct.length > 0) return direct;
				if (cfg.region === region && typeof cfg.baseURL === "string" && cfg.baseURL.length > 0) return cfg.baseURL;
				return fallbackBase;
			};
			const testOf = (cfg) => {
				if (cfg === null) return { state: "idle", error: null };
				const state = region === "cn" ? cfg.cnConnectionTestState : cfg.connectionTestState;
				const error = region === "cn" ? cfg.cnConnectionTestError : cfg.connectionTestError;
				if (state === undefined && cfg.connectionTest && cfg.region === region) {
					const fallbackState = cfg.connectionTest.state === "success" || cfg.connectionTest.state === "error" ? cfg.connectionTest.state : "idle";
					return { state: fallbackState, error: cfg.connectionTest.error || null };
				}
				return { state: state === "success" || state === "error" ? state : "idle", error: error || null };
			};
			const [baseURL, setBaseURL] = react.useState(() => baseOf(config));
			const [defaultApi, setDefaultApi] = react.useState(() => config !== null && typeof config.defaultApi === "string" ? config.defaultApi : "openai-completions");
			const [testing, setTesting] = react.useState(false);
			const [testResult, setTestResult] = react.useState(() => testOf(config));
			const seqRef = react.useRef(0);
			const entryTestRef = react.useRef(false);
			const effectBaseURL = baseOf(config);
			const effectDefaultApi = config !== null && typeof config.defaultApi === "string" ? config.defaultApi : "openai-completions";
			const effectTest = testOf(config);

			react.useEffect(() => {
				setBaseURL(effectBaseURL);
				setDefaultApi(effectDefaultApi);
				setTestResult(effectTest);
				seqRef.current += 1;
				setTesting(false);
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, [region, effectBaseURL, effectDefaultApi, effectTest.state, effectTest.error]);

			const badge = config === null
				? { text: t("loading"), className: "odg-badge" }
				: !signedIn
					? { text: stationBadgeText(t, region, t("status.signInFirst")), className: "odg-badge odg-err" }
					: !keyConfigured
						? { text: stationBadgeText(t, region, t("key.unavailable")), className: "odg-badge odg-warn" }
						: testing
							? { text: stationBadgeText(t, region, t("test.testing")), className: "odg-badge odg-warn" }
							: testResult.state === "success"
								? { text: stationBadgeText(t, region, t("test.success")), className: "odg-badge odg-ok" }
								: testResult.state === "error"
									? { text: stationBadgeText(t, region, t("test.failed")), className: "odg-badge odg-err" }
									: { text: stationBadgeText(t, region, t("test.untested")), className: "odg-badge" };

			const runTest = async () => {
				if (!ready || testing || String(baseURL || "").trim().length === 0) return;
				const seq = ++seqRef.current;
				setTesting(true);
				try {
					const saved = await requestJson(API.config, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ stationRegion: region, baseURL: String(baseURL || "").trim(), defaultApi })
					});
					if (seq !== seqRef.current) return;
					if (saved.res.status === 0 || !saved.json || saved.json.ok !== true) {
						setTesting(false);
						props.onMessage?.(interpolate(t("status.saveFailed"), { msg: errorTextOf(saved.res, saved.json) }), "err");
						return;
					}
					const { res, json } = await requestJson(API.test, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ region, baseURL: String(baseURL || "").trim() })
					});
					if (seq !== seqRef.current) return;
					setTesting(false);
					if (res.status === 0 || !json || json.ok !== true) {
						const reason = String((json && json.error) || errorTextOf(res, json));
						setTestResult({ state: "error", error: reason });
						props.onMessage?.(reason, "err");
						return;
					}
					setTestResult({ state: "success", error: null });
				} catch (error) {
					if (seq !== seqRef.current) return;
					setTesting(false);
					const reason = String((error && error.message) || error);
					setTestResult({ state: "error", error: reason });
					props.onMessage?.(reason, "err");
				}
			};

			react.useEffect(() => {
				if (!ready || !configLoaded || baseURL !== effectBaseURL) return undefined;
				if (entryTestRef.current) return undefined;
				entryTestRef.current = true;
				let completed = false;
				void runTest().then(() => {
					completed = true;
				});
				return () => {
					if (!completed) entryTestRef.current = false;
				};
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, [ready, region, configLoaded, baseURL, effectBaseURL, effectDefaultApi, effectTest.state, effectTest.error]);

			const children = [h(StationHead, { key: "head", t, region, badge, message: props.message })];
			if (config !== null && enabled && signedIn) {
				children.push(h("div", { key: "row", className: "odg-connection-grid" }, [
					h("label", { key: "base", className: "odg-field-group odg-connection-gateway", htmlFor: "odg-base-" + region }, [
						h("span", { key: "l", className: "odg-label" }, t("field.baseUrl")),
						h("input", {
							key: "i",
							id: "odg-base-" + region,
							className: "odg-field",
							type: "text",
							value: baseURL,
							placeholder: region === "cn" ? "https://api.opendesign.cn/v1" : "https://amr-link.open-design.ai/v1",
							onChange: (event) => {
								seqRef.current += 1;
								setBaseURL(event.target.value);
								setTesting(false);
								setTestResult({ state: "idle", error: null });
							}
						})
					]),
					h("label", { key: "api", className: "odg-field-group odg-connection-protocol", htmlFor: "odg-api-" + region }, [
						h("span", { key: "l", className: "odg-label" }, t("field.defaultApi")),
						h("div", { key: "s-wrap", className: "odg-select-wrap" }, h("select", {
							key: "s",
							id: "odg-api-" + region,
							className: "odg-field",
							value: defaultApi,
							onChange: (event) => setDefaultApi(event.target.value)
						}, [
							h("option", { key: "chat", value: "openai-completions" }, t("api.chat")),
							h("option", { key: "responses", value: "openai-responses" }, t("api.responses")),
							h("option", { key: "messages", value: "anthropic-messages" }, t("api.messages"))
						]))
					]),
					h("div", { key: "actions", className: "odg-connection-actions" }, [
						h("button", {
							key: "test",
							type: "button",
							className: "odg-btn",
							disabled: testing || !ready || String(baseURL || "").trim().length === 0,
							onClick: () => { void runTest(); }
						}, t("btn.test"))
					])
				]));
			}
			return h("div", { className: "odg-station-block", "data-region": region }, children);
		}

		function StationModelsPanel(props) {
			const t = props.t;
			const region = props.region;
			const config = props.config;
			const enabled = props.enabled === true;
			const signedIn = props.signedIn === true;
			const keyConfigured = props.keyConfigured === true;
			const ready = enabled && signedIn && keyConfigured;
			const regionBase = config !== null && typeof config === "object" ? (region === "cn" ? config.cnBaseURL : config.interBaseURL) || "" : "";
			const regionDefaultApi = config !== null && typeof config === "object" && typeof config.defaultApi === "string" ? config.defaultApi : "";
			const [info, setInfo] = react.useState(null);
			const [loading, setLoading] = react.useState(false);
			const [query, setQuery] = react.useState("");
			const [refreshing, setRefreshing] = react.useState(false);
			const [checking, setChecking] = react.useState(false);
			const [checkResults, setCheckResults] = react.useState({});
			const [selecting, setSelecting] = react.useState(false);
			const [effortMenu, setEffortMenu] = react.useState(null);
			const [effortSelected, setEffortSelected] = react.useState([]);
			const effortMenuRef = react.useRef(null);
			const infoRef = react.useRef(null);
			const seqRef = react.useRef(0);
			const checkSeqRef = react.useRef(0);
			const pendingToggleIdsRef = react.useRef(new Set());
			const saveChainRef = react.useRef(Promise.resolve());
			const entryRefreshRef = react.useRef(false);
			infoRef.current = info;

			const selectedEffortsOf = (row) => Array.isArray(row.selectedEfforts) ? row.selectedEfforts : Array.isArray(row.efforts) ? row.efforts : [];
			const rowPreference = (row) => {
				const selected = Array.isArray(row.selectedEfforts) ? row.selectedEfforts : undefined;
				return {
					id: row.id,
					enabled: row.enabled !== false,
					...(selected !== undefined ? { selectedEfforts: [...selected] } : {}),
					defaultEffort: typeof row.defaultEffort === "string" && row.defaultEffort.length > 0 ? row.defaultEffort : null
				};
			};
			const currentModelPreferences = (overrideId, overrideSelected, overrideDefault) => {
				const currentInfo = infoRef.current;
				const candidates = currentInfo !== null && Array.isArray(currentInfo.candidates) ? currentInfo.candidates : [];
				const seen = new Set(candidates.map((row) => row.id));
				const extras = currentInfo !== null && Array.isArray(currentInfo.configured)
					? currentInfo.configured.filter((row) => !seen.has(row.id))
					: [];
				return [...candidates, ...extras].map((row) => {
					const preference = rowPreference(row);
					if (overrideId !== undefined && row.id === overrideId) {
						return {
							...preference,
							...(overrideSelected !== undefined ? { selectedEfforts: [...overrideSelected] } : {}),
							...(overrideDefault !== undefined ? { defaultEffort: overrideDefault } : {})
						};
					}
					return preference;
				});
			};
			const updateRowEfforts = (id, selectedEfforts) => {
				const currentInfo = infoRef.current;
				if (currentInfo === null || typeof currentInfo !== "object") return;
				const updateRow = (row) => row.id === id ? { ...row, selectedEfforts: [...selectedEfforts] } : row;
				const next = {
					...currentInfo,
					...(Array.isArray(currentInfo.candidates) ? { candidates: currentInfo.candidates.map(updateRow) } : {}),
					...(Array.isArray(currentInfo.configured) ? { configured: currentInfo.configured.map(updateRow) } : {}),
					...(Array.isArray(currentInfo.served) ? { served: currentInfo.served.map(updateRow) } : {})
				};
				infoRef.current = next;
				setInfo(next);
			};
			const updateRowDefault = (id, defaultEffort) => {
				const currentInfo = infoRef.current;
				if (currentInfo === null || typeof currentInfo !== "object") return;
				const updateRow = (row) => {
					if (row.id !== id) return row;
					if (typeof defaultEffort === "string" && defaultEffort.length > 0) return { ...row, defaultEffort };
					const { defaultEffort: _removed, ...rest } = row;
					return rest;
				};
				const next = {
					...currentInfo,
					...(Array.isArray(currentInfo.candidates) ? { candidates: currentInfo.candidates.map(updateRow) } : {}),
					...(Array.isArray(currentInfo.configured) ? { configured: currentInfo.configured.map(updateRow) } : {}),
					...(Array.isArray(currentInfo.served) ? { served: currentInfo.served.map(updateRow) } : {})
				};
				infoRef.current = next;
				setInfo(next);
			};
			const updateRowsEnabled = (ids, enabledValue) => {
				const currentInfo = infoRef.current;
				if (currentInfo === null || typeof currentInfo !== "object") return;
				const targets = new Set(ids);
				const updateRow = (row) => targets.has(row.id) ? { ...row, enabled: enabledValue } : row;
				const next = {
					...currentInfo,
					...(Array.isArray(currentInfo.candidates) ? { candidates: currentInfo.candidates.map(updateRow) } : {}),
					...(Array.isArray(currentInfo.configured) ? { configured: currentInfo.configured.map(updateRow) } : {}),
					...(Array.isArray(currentInfo.served) ? { served: currentInfo.served.map(updateRow) } : {})
				};
				infoRef.current = next;
				setInfo(next);
			};
			const runModelWrite = (url, payload) => {
				const task = saveChainRef.current.then(async () => {
					const body = typeof payload === "function" ? payload() : payload;
					return requestJson(url, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify(body)
					});
				});
				saveChainRef.current = task.then(() => undefined, () => undefined);
				return task;
			};

			react.useEffect(() => {
				seqRef.current += 1;
				checkSeqRef.current += 1;
				setChecking(false);
				setRefreshing(false);
				setCheckResults({});
				setSelecting(false);
				setEffortMenu(null);
				setEffortSelected([]);
				if (!ready) {
					infoRef.current = null;
					setInfo(null);
					setLoading(false);
					return undefined;
				}
				if (!entryRefreshRef.current) {
					entryRefreshRef.current = true;
					let completed = false;
					void readModels().then(() => {
						completed = true;
					});
					return () => {
						seqRef.current += 1;
						if (!completed) entryRefreshRef.current = false;
					};
				}
				let alive = true;
				const seq = ++seqRef.current;
				setLoading(true);
				requestJson(API.info + "?region=" + encodeURIComponent(region)).then(({ res, json }) => {
					if (!alive || seq !== seqRef.current) return;
					setLoading(false);
					if (res.status === 0 || !json || json.ok !== true) {
						infoRef.current = null;
						setInfo(null);
						props.onMessage?.(interpolate(t("status.fetchFailed"), { msg: errorTextOf(res, json) }), "err");
						return;
					}
					infoRef.current = json;
					setInfo(json);
				}).catch((error) => {
					if (!alive || seq !== seqRef.current) return;
					setLoading(false);
					infoRef.current = null;
					setInfo(null);
					props.onMessage?.(interpolate(t("status.fetchFailed"), { msg: String((error && error.message) || error) }), "err");
				});
				return () => {
					alive = false;
					seqRef.current += 1;
				};
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, [region, ready, regionBase, regionDefaultApi]);

			react.useEffect(() => {
				if (info === null) return;
				if (typeof info.error === "string" && info.error.length > 0) props.onMessage?.(info.error, "err");
				if (typeof info.plansError === "string" && info.plansError.length > 0) props.onMessage?.(interpolate(t("models.plansError"), { msg: info.plansError }), "err");
				// eslint-disable-next-line react-hooks/exhaustive-deps
				}, [info]);

			react.useEffect(() => {
				if (effortMenu === null) return undefined;
				const closeOnOutside = (event) => {
					const target = event.target;
					if (target === null || target === undefined) return;
					const menu = effortMenuRef.current;
					if (menu !== null && typeof menu.contains === "function" && menu.contains(target)) return;
					if (typeof target.closest === "function" && target.closest("[data-effort-trigger]") !== null) return;
					setEffortMenu(null);
					setEffortSelected([]);
				};
				if (typeof document === "undefined" || typeof document.addEventListener !== "function") return undefined;
				document.addEventListener("pointerdown", closeOnOutside);
				document.addEventListener("click", closeOnOutside);
				return () => {
					if (typeof document === "undefined" || typeof document.removeEventListener !== "function") return;
					document.removeEventListener("pointerdown", closeOnOutside);
					document.removeEventListener("click", closeOnOutside);
				};
			}, [effortMenu]);

			const signInBadge = config !== null && enabled && !signedIn
				? { text: t("status.signInFirst"), className: "odg-badge odg-err" }
				: undefined;
			const head = h(StationHead, { key: "head", t, region, badge: signInBadge, message: props.message });
			if (config === null || !ready) return h("div", { className: "odg-station-block", "data-region": region }, [head]);

			const candidates = info !== null && Array.isArray(info.candidates) ? info.candidates : [];
			const duplicateFamilyIds = duplicateModelFamilyIds(candidates);
			const orderedCandidates = orderedModelCandidates(candidates, checkResults, duplicateFamilyIds);
			const needle = query.trim().toLowerCase();
			const filtered = needle.length === 0
				? orderedCandidates
				: orderedCandidates.filter((row) => String(row.id).toLowerCase().includes(needle) || String(row.name ?? "").toLowerCase().includes(needle));
			const effortMenuRow = effortMenu !== null ? candidates.find((row) => row.id === effortMenu.id) : undefined;
			const hasConfigured = info !== null && Array.isArray(info.configured) && info.configured.length > 0;
			const servesSelection = info !== null && (info.modelSource === "selected" || hasConfigured);
			const enabledCount = candidates.filter((row) => row.enabled !== false).length;
			const availabilityCounts = { available: 0, unavailable: 0, noResponse: 0 };
			for (const row of candidates) {
				const result = checkResults[row.id];
				if (result === "available" || result === "unavailable" || result === "noResponse") availabilityCounts[result] += 1;
			}
			const selectMode = modelSelectionMode(candidates, checkResults);
			const selectLabel = selectMode === "available"
				? t("models.selectAvailable")
				: selectMode === "all" ? t("models.selectAll") : t("models.selectNone");

			const readModels = async () => {
				if (refreshing || checking) return;
				setRefreshing(true);
				checkSeqRef.current += 1;
				setChecking(false);
				setCheckResults({});
				setEffortMenu(null);
				setEffortSelected([]);
				const seq = ++seqRef.current;
				const { res, json } = await requestJson(API.info + "?region=" + encodeURIComponent(region) + "&force=1");
				if (seq !== seqRef.current) return;
				if (res.status === 0 || !json || json.ok !== true) {
					if (seq === seqRef.current) setRefreshing(false);
					props.onMessage?.(interpolate(t("status.fetchFailed"), { msg: errorTextOf(res, json) }), "err");
					return;
				}
				infoRef.current = json;
				setInfo(json);
				await runAvailabilityCheck();
				if (seq === seqRef.current) setRefreshing(false);
			};

			const toggleModel = async (row) => {
				if (pendingToggleIdsRef.current.has(row.id)) return;
				pendingToggleIdsRef.current.add(row.id);
				const currentInfo = infoRef.current;
				const candidatesNow = currentInfo !== null && Array.isArray(currentInfo.candidates) ? currentInfo.candidates : [];
				const currentRow = candidatesNow.find((candidate) => candidate.id === row.id) ?? row;
				const previousEnabled = currentRow.enabled !== false;
				const enabledValue = !previousEnabled;
				const selectedEfforts = Array.isArray(currentRow.selectedEfforts) ? [...currentRow.selectedEfforts] : undefined;
				const defaultEffort = typeof currentRow.defaultEffort === "string" && currentRow.defaultEffort.length > 0 ? currentRow.defaultEffort : null;
				updateRowsEnabled([row.id], enabledValue);
				try {
					const { res, json } = await runModelWrite(API.toggleModel, {
						id: row.id,
						enabled: enabledValue,
						region,
						...(selectedEfforts !== undefined ? { selectedEfforts } : {}),
						defaultEffort
					});
					if (res.status === 0 || !json || json.ok !== true) {
						updateRowsEnabled([row.id], previousEnabled);
						props.onMessage?.(interpolate(t("status.updateFailed"), { msg: errorTextOf(res, json) }), "err");
					}
				} catch (error) {
					updateRowsEnabled([row.id], previousEnabled);
					props.onMessage?.(interpolate(t("status.updateFailed"), { msg: String((error && error.message) || error) }), "err");
				} finally {
					pendingToggleIdsRef.current.delete(row.id);
				}
			};

			const toggleEffort = async (row, effort) => {
				if (refreshing || checking || selecting || checkResults[row.id] !== "available") return;
				const previous = [...selectedEffortsOf(row)];
				const previousDefault = typeof row.defaultEffort === "string" && row.defaultEffort.length > 0 ? row.defaultEffort : undefined;
				const chosen = previous.includes(effort) ? previous.filter((level) => level !== effort) : [...previous, effort];
				const available = Array.isArray(row.efforts) ? row.efforts : [];
				const selectedEfforts = available.filter((level) => chosen.includes(level));
				let defaultEffort = previousDefault;
				if (previousDefault === effort && !selectedEfforts.includes(effort)) {
					if (selectedEfforts.length === 0) defaultEffort = undefined;
					else defaultEffort = selectedEfforts.includes("high") ? "high" : selectedEfforts.includes("medium") ? "medium" : selectedEfforts[0];
				}
				updateRowEfforts(row.id, selectedEfforts);
				setEffortSelected([...selectedEfforts]);
				if (defaultEffort !== previousDefault) updateRowDefault(row.id, defaultEffort);
				const payload = { region, models: currentModelPreferences(row.id, selectedEfforts, defaultEffort ?? null) };
				const { res, json } = await runModelWrite(API.updateModels, payload);
				if (res.status === 0 || !json || json.ok !== true) {
					updateRowEfforts(row.id, previous);
					setEffortSelected(previous);
					if (defaultEffort !== previousDefault) updateRowDefault(row.id, previousDefault);
					props.onMessage?.(interpolate(t("status.updateFailed"), { msg: errorTextOf(res, json) }), "err");
					return;
				}
			};

			const toggleDefaultEffort = async (row, effort) => {
				if (refreshing || checking || selecting || checkResults[row.id] !== "available") return;
				const previousSelected = [...selectedEffortsOf(row)];
				const previousDefault = typeof row.defaultEffort === "string" && row.defaultEffort.length > 0 ? row.defaultEffort : undefined;
				if (previousDefault === effort) return;
				const available = Array.isArray(row.efforts) ? row.efforts : [];
				const selectedEfforts = previousSelected.includes(effort)
					? previousSelected
					: available.filter((level) => previousSelected.includes(level) || level === effort);
				const effortsChanged = selectedEfforts.length !== previousSelected.length || selectedEfforts.some((level, index) => level !== previousSelected[index]);
				updateRowDefault(row.id, effort);
				if (effortsChanged) updateRowEfforts(row.id, selectedEfforts);
				setEffortSelected([...selectedEfforts]);
				const payload = { region, models: currentModelPreferences(row.id, selectedEfforts, effort) };
				const { res, json } = await runModelWrite(API.updateModels, payload);
				if (res.status === 0 || !json || json.ok !== true) {
					updateRowDefault(row.id, previousDefault);
					if (effortsChanged) updateRowEfforts(row.id, previousSelected);
					setEffortSelected(previousSelected);
					props.onMessage?.(interpolate(t("status.updateFailed"), { msg: errorTextOf(res, json) }), "err");
				}
			};

			const toggleEffortMenu = (row, event) => {
				if (effortMenu !== null && effortMenu.id === row.id) {
					setEffortMenu(null);
					setEffortSelected([]);
					return;
				}
				const target = event && event.currentTarget;
				const rect = target && typeof target.getBoundingClientRect === "function" ? target.getBoundingClientRect() : null;
				if (rect === null || typeof window === "undefined") {
					setEffortMenu(null);
					return;
				}
				const currentInfo = infoRef.current;
				const currentCandidates = currentInfo !== null && Array.isArray(currentInfo.candidates) ? currentInfo.candidates : [];
				const currentRow = currentCandidates.find((candidate) => candidate.id === row.id) ?? row;
				setEffortSelected([...selectedEffortsOf(currentRow)]);
				const menuHeight = 220;
				const above = rect.bottom + menuHeight > window.innerHeight && rect.top > menuHeight;
				setEffortMenu({
					id: row.id,
					top: above ? rect.top - 6 : rect.bottom + 6,
					right: Math.max(8, window.innerWidth - rect.right),
					above
				});
			};

			const persistModelOrder = (rows) => {
				const order = rows.map((row) => row.id);
				if (order.length === 0) return;
				void requestJson(API.order, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ region, order })
				}).catch(() => undefined);
			};

			const markNoResponse = () => {
				const currentInfo = infoRef.current;
				const listed = currentInfo !== null && Array.isArray(currentInfo.candidates) ? currentInfo.candidates : [];
				const next = {};
				for (const item of listed) {
					if (item && typeof item.id === "string") next[item.id] = "noResponse";
				}
				setCheckResults(next);
				persistModelOrder(orderedModelCandidates(listed, next, duplicateModelFamilyIds(listed)));
			};

			const runAvailabilityCheck = async () => {
				const seq = ++checkSeqRef.current;
				setChecking(true);
				try {
					const { res, json } = await requestJson(API.check, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ region })
					});
					if (seq !== checkSeqRef.current) return;
					if (res.status === 0 || !json || json.ok !== true) {
						markNoResponse();
						return;
					}
					const checks = Array.isArray(json.checks) ? json.checks : [];
					const next = {};
					for (const check of checks) {
						if (!check || typeof check.model !== "string") continue;
						const availability = check.availability;
						next[check.model] = availability === "available"
							? "available"
							: availability === "unavailable" || availability === "blocked" ? "unavailable" : "noResponse";
					}
					const currentInfo = infoRef.current;
					const listed = currentInfo !== null && Array.isArray(currentInfo.candidates) ? currentInfo.candidates : [];
					for (const item of listed) {
						if (item && typeof item.id === "string" && next[item.id] === undefined) next[item.id] = "noResponse";
					}
					setCheckResults(next);
					persistModelOrder(orderedModelCandidates(listed, next, duplicateModelFamilyIds(listed)));
				} catch (error) {
					if (seq !== checkSeqRef.current) return;
					markNoResponse();
				} finally {
					if (seq === checkSeqRef.current) setChecking(false);
				}
			};

			const selectModels = async () => {
				if (selecting || refreshing || checking) return;
				const currentInfo = infoRef.current;
				const listed = currentInfo !== null && Array.isArray(currentInfo.candidates) ? currentInfo.candidates : [];
				if (listed.length === 0) return;
				const mode = modelSelectionMode(listed, checkResults);
				const targetSet = new Set(modelSelectionTargetIds(listed, checkResults, mode));
				const currentEnabled = new Set(listed.filter((row) => row.enabled !== false).map((row) => row.id));
				if (targetSet.size === currentEnabled.size && [...targetSet].every((id) => currentEnabled.has(id))) return;
				const listedIds = new Set(listed.map((row) => row.id));
				const previous = new Map(listed.map((row) => [row.id, row.enabled !== false]));
				setSelecting(true);
				updateRowsEnabled(listed.filter((row) => targetSet.has(row.id)).map((row) => row.id), true);
				updateRowsEnabled(listed.filter((row) => !targetSet.has(row.id)).map((row) => row.id), false);
				try {
					const preferences = currentModelPreferences().map((pref) => listedIds.has(pref.id) ? { ...pref, enabled: targetSet.has(pref.id) } : pref);
					const { res, json } = await runModelWrite(API.updateModels, { region, models: preferences });
					if (res.status === 0 || !json || json.ok !== true) {
						for (const [id, enabledValue] of previous) updateRowsEnabled([id], enabledValue);
						props.onMessage?.(interpolate(t("status.updateFailed"), { msg: errorTextOf(res, json) }), "err");
					}
				} catch (error) {
					for (const [id, enabledValue] of previous) updateRowsEnabled([id], enabledValue);
					props.onMessage?.(interpolate(t("status.updateFailed"), { msg: String((error && error.message) || error) }), "err");
				} finally {
					setSelecting(false);
				}
			};

			const fetchLabel = refreshing ? t("btn.fetching") : t("btn.refreshModels");
			const children = [head];
			children.push(h("div", { key: "actions", className: "odg-model-actions" }, [
				candidates.length > 0 ? h("input", {
					key: "search",
					className: "odg-field odg-model-search",
					type: "search",
					value: query,
					placeholder: t("models.search"),
					"aria-label": t("models.search"),
					onChange: (event) => setQuery(event.target.value)
				}) : null,
				h("div", { key: "buttons", className: "odg-model-buttons" }, [
					h("button", {
						key: "fetch",
						type: "button",
						className: "odg-btn",
						disabled: refreshing || checking,
						onClick: () => { void readModels(); }
					}, stableButtonLabel(fetchLabel, [t("btn.refreshModels"), t("btn.fetching")]))
				])
			]));
			if (info === null || loading) {
				children.push(skeletonBlock("models-skeleton-" + region, 6));
			} else if (!servesSelection) {
				children.push(h("div", { key: "mode", className: "odg-label" }, t("models.all")));
			}
			if (info !== null && !loading) {
				if (candidates.length === 0) {
					children.push(h("div", { key: "none", className: "odg-hint" }, t("models.none")));
				} else {
					children.push(h("div", { key: "picker", className: "odg-col" }, [
						filtered.length > 0
							? h("ul", { key: "list", className: "odg-list" }, filtered.map((row) => {
								const label = duplicateFamilyIds.has(row.id) ? row.id : (row.name ?? row.id);
								const enabledValue = row.enabled !== false;
								const efforts = Array.isArray(row.efforts) ? row.efforts : [];
								const reasoning = efforts.length > 0;
								const editing = effortMenu !== null && effortMenu.id === row.id;
							const checkResult = refreshing ? null : checkResults[row.id];
							const canEditEffort = reasoning && checkResult === "available" && !refreshing && !checking && !selecting;
							const multiplierRaw = refreshing ? null : typeof row.multiplier === "number"
									? row.multiplier
									: typeof row.creditMultiplier === "number" ? row.creditMultiplier : null;
								const multiplierLabel = multiplierRaw !== null && Number.isFinite(multiplierRaw)
									? String(Math.round(multiplierRaw * 10000) / 10000)
									: null;
								const resultBadge = checkResult === "available"
									? { text: t("check.available"), className: "odg-badge odg-ok" }
									: checkResult === "unavailable"
										? { text: t("check.unavailableShort"), className: "odg-badge odg-err" }
										: checkResult === "noResponse"
											? { text: t("check.noResponse"), className: "odg-badge" }
											: null;
								return h("li", { key: row.id, className: "odg-model-item", "data-model": row.id }, [
									h("div", { key: "row", className: "odg-model-row" }, [
										h("button", {
											key: "switch",
											type: "button",
											role: "switch",
											"aria-checked": enabledValue,
											"aria-label": t("models.toggle") + " " + label,
											className: "odg-switch",
											onClick: () => { void toggleModel(row); }
										}),
											h("span", { key: "name", className: "odg-cand-name" }, label),
											h("div", { key: "actions", className: "odg-model-row-actions" }, [
												multiplierLabel !== null
													? h("span", { key: "api-mult", className: "odg-api-mult" }, interpolate(t("models.apiWalletMultiplier"), { mult: multiplierLabel }))
													: null,
												resultBadge !== null
													? h("span", { key: "result", className: resultBadge.className, role: "status", "aria-live": "polite" }, resultBadge.text)
													: null,
												h("button", {
												key: "efforts",
												type: "button",
											className: "odg-btn odg-btn-compact",
											disabled: !canEditEffort,
											"aria-expanded": canEditEffort && editing,
											"data-effort-trigger": row.id,
											onClick: (event) => {
												if (canEditEffort) toggleEffortMenu(row, event);
											}
											}, t("btn.editEfforts"))
										])
									])
								]);
							}))
							: h("div", { key: "nomatch", className: "odg-hint" }, t("models.noMatch"))
						]));
					}
					children.push(h("div", { key: "summary", className: "odg-model-summary-row" }, [
						h("div", { key: "text", className: "odg-hint odg-model-summary", "aria-live": "polite" }, [
							modelSummarySegment(t, "total", t("models.summaryTotal"), candidates.length, refreshing),
							" · ",
							modelSummarySegment(t, "enabled", t("models.summaryEnabled"), enabledCount, refreshing),
							" · ",
							modelSummarySegment(t, "available", t("models.summaryAvailable"), availabilityCounts.available, checking || refreshing),
							" · ",
							modelSummarySegment(t, "unavailable", t("models.summaryUnavailable"), availabilityCounts.unavailable, checking || refreshing),
							" · ",
							modelSummarySegment(t, "noResponse", t("models.summaryNoResponse"), availabilityCounts.noResponse, checking || refreshing)
						]),
						h("button", {
							key: "select",
							type: "button",
							className: "odg-btn odg-btn-compact",
							disabled: selecting || refreshing || checking,
							onClick: () => { void selectModels(); }
						}, selectLabel)
					]));
				}
			if (effortMenu !== null && effortMenuRow !== undefined && Array.isArray(effortMenuRow.efforts)) {
				children.push(h("div", {
					key: "effort-menu",
					ref: effortMenuRef,
					className: "odg-effort-menu",
					role: "group",
					"aria-label": t("models.effortPanel"),
					style: { top: effortMenu.top, right: effortMenu.right, transform: effortMenu.above ? "translateY(-100%)" : undefined }
					}, [
						h("div", { key: "title", className: "odg-effort-menu-title" }, t("models.effortPanel")),
						...effortMenuRow.efforts.map((effort) => {
							const isDefault = typeof effortMenuRow.defaultEffort === "string" && effortMenuRow.defaultEffort === effort;
							return h("div", { key: effort, className: "odg-effort-option" }, [
								h("label", { key: "choice", className: "odg-effort-choice" }, [
									h("input", {
										key: "checkbox",
										type: "checkbox",
										checked: effortSelected.includes(effort),
										onChange: () => { void toggleEffort(effortMenuRow, effort); }
									}),
									h("span", { key: "text" }, effort)
								]),
								h("div", { key: "default", className: "odg-effort-default" }, [
									h("button", {
										key: "switch",
										type: "button",
										role: "switch",
										className: "odg-switch odg-effort-default-switch",
										"aria-checked": isDefault,
										"aria-label": t("models.effortDefault") + " " + effort,
										onClick: (event) => {
											event.preventDefault();
											event.stopPropagation();
											void toggleDefaultEffort(effortMenuRow, effort);
										}
									}),
									h("span", { key: "label", className: "odg-effort-default-label" }, t("models.effortDefault"))
								])
							]);
						})
					]));
			}
			return h("div", { className: "odg-station-block", "data-region": region }, children);
		}

		function StationUsagePanel(props) {
			const t = props.t;
			const region = props.region;
			const config = props.config;
			const enabled = props.enabled === true;
			const signedIn = props.signedIn === true;
			const keyConfigured = props.keyConfigured === true;
			const ready = enabled && signedIn && keyConfigured;
			const [usage, setUsage] = react.useState(null);
			const [resetCards, setResetCards] = react.useState(null);
			const [resetBusy, setResetBusy] = react.useState(false);
			const [showUsage, setShowUsage] = react.useState(() => stationShowUsageOf(config, region));
			const [settingShowUsage, setSettingShowUsage] = react.useState(false);
			const [refreshing, setRefreshing] = react.useState(false);
			const [now, setNow] = react.useState(() => Date.now());
			const seqRef = react.useRef(0);
			const onMessageRef = react.useRef(props.onMessage);
			onMessageRef.current = props.onMessage;
			const configShowUsage = stationShowUsageOf(config, region);

			react.useEffect(() => {
				setShowUsage(configShowUsage);
				setSettingShowUsage(false);
			}, [configShowUsage, region]);

			const toggleShowUsage = async () => {
				if (settingShowUsage) return;
				const next = !showUsage;
				setShowUsage(next);
				announceUsageVisibility(region, next);
				setSettingShowUsage(true);
				try {
					const { res, json } = await requestJson(API.config, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ stationRegion: region, showUsage: next })
					});
					if (res.status === 0 || !json || json.ok !== true) {
						setShowUsage(!next);
						announceUsageVisibility(region, !next);
						onMessageRef.current?.(interpolate(t("usage.saveFailed"), { msg: errorTextOf(res, json) }), "err");
						return;
					}
				} catch (error) {
					setShowUsage(!next);
					announceUsageVisibility(region, !next);
					onMessageRef.current?.(interpolate(t("usage.saveFailed"), { msg: String((error && error.message) || error) }), "err");
				} finally {
					setSettingShowUsage(false);
				}
			};

			const load = react.useCallback(async (force) => {
				const seq = ++seqRef.current;
				try {
					const [usageResult, cardsResult] = await Promise.all([
						requestJson(API.usage + "?region=" + encodeURIComponent(region) + (force ? "&force=1" : "")),
						requestJson(API.resetCards + "?region=" + encodeURIComponent(region))
					]);
					if (seq !== seqRef.current) return;
					const { res, json } = usageResult;
					if (!res.ok || json === null || json.ok !== true || json.region !== region) {
						const msg = json !== null && typeof json === "object" && json.ok === true ? "region mismatch" : String((json && json.error) || "HTTP " + res.status);
						setUsage({ error: msg });
						onMessageRef.current?.(interpolate(t("usage.quotaFailed"), { msg }), "err");
					} else {
						setUsage(json);
						const quota = json.quota;
						if (quota !== null && typeof quota === "object" && quota.ok !== true) {
							onMessageRef.current?.(interpolate(t("usage.quotaFailed"), { msg: String(quota.error ?? "unknown error") }), "err");
						}
					}
					if (cardsResult.json !== null && cardsResult.json !== undefined) {
						const cards = cardsResult.json.region === region ? cardsResult.json : { ok: false, cards: [], count: 0, error: "region mismatch" };
						setResetCards(cards);
						if (cards.ok !== true) {
							onMessageRef.current?.(interpolate(t("sw.resetCardsFailed"), { msg: String(cards.error || "unknown error") }), "err");
						}
					}
				} catch (error) {
					if (seq !== seqRef.current) return;
					const msg = String((error && error.message) || error);
					setUsage({ error: msg });
					onMessageRef.current?.(interpolate(t("usage.quotaFailed"), { msg }), "err");
				}
			}, [region]);

			react.useEffect(() => {
				seqRef.current += 1;
				setResetBusy(false);
				if (!ready) {
					setUsage(null);
					setResetCards(null);
					setRefreshing(false);
					return undefined;
				}
				let alive = true;
				let pending = 0;
				const refresh = (force) => {
					if (!alive) return;
					pending += 1;
					setRefreshing(true);
					setNow(Date.now());
					void load(force).finally(() => {
						pending = Math.max(0, pending - 1);
						if (alive && pending === 0) {
							setRefreshing(false);
							setNow(Date.now());
						}
					});
				};
				refresh(false);
				const timer = setInterval(() => refresh(false), 60000);
				const onRefresh = () => refresh(true);
				usageRefreshListeners.add(onRefresh);
				usageRegionRefreshListeners[region].add(onRefresh);
				const onVisible = () => {
					if (typeof document === "undefined" || document.visibilityState !== "hidden") refresh(false);
				};
				if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
					document.addEventListener("visibilitychange", onVisible);
				}
				return () => {
					alive = false;
					seqRef.current += 1;
					clearInterval(timer);
					usageRefreshListeners.delete(onRefresh);
					usageRegionRefreshListeners[region].delete(onRefresh);
					if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
						document.removeEventListener("visibilitychange", onVisible);
					}
				};
			}, [ready, load]);

			const signInBadge = config !== null && enabled && !signedIn
				? { text: t("status.signInFirst"), className: "odg-badge odg-err" }
				: undefined;
			const showToggle = h("div", { key: "show", className: "odg-usage-head-toggle" }, [
				h("button", {
					key: "switch",
					type: "button",
					role: "switch",
					"aria-checked": showUsage,
					"aria-label": t("usage.show"),
					className: "odg-switch",
					disabled: settingShowUsage,
					onClick: () => { void toggleShowUsage(); }
				}),
				h("span", { key: "s", className: "odg-usage-toggle-label" }, t("usage.show"))
			]);
			const head = h(StationHead, { key: "head", t, region, badge: signInBadge, right: signedIn ? showToggle : undefined, message: props.message });
			if (!signedIn) return h("div", { className: "odg-station-block", "data-region": region }, [head]);

			const useCardReset = async (cardId) => {
				if (resetBusy) return;
				setResetBusy(true);
				const { res, json } = await requestJson(API.resetUse, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ cardId, region })
				});
				setResetBusy(false);
				if (res.status === 0 || !json || json.ok !== true) {
					onMessageRef.current?.(interpolate(t("sw.resetFailed"), { msg: errorTextOf(res, json) }), "err");
					return;
				}
				onMessageRef.current?.(t("sw.resetUsed"), "ok");
				announceUsageRefreshFor(region);
			};

			const usageBlock = () => {
				if (usage === null) return h("div", { key: "usage-skeleton", className: "odg-skeleton-panel", "aria-hidden": true });
				if (typeof usage.error === "string" && usage.error.length > 0) return null;
				const quota = usage.quota ?? null;
				if (quota === null || quota.ok !== true) return null;
				const nodes = [];
				if (hasPaygWallet(quota)) {
					const balance = paygBalanceOf(quota, region);
					nodes.push(h("div", { key: "payg", className: "odgw-row-label odg-payg-row" }, [
						h("span", { key: "name" }, t("usage.paygBalance")),
						h("span", { key: "amount", className: "odg-payg-amount" }, refreshing
							? h("span", { className: "odgw-spinner", "aria-label": t("loading") })
							: fmtMoney(balance.amount, balance.currency))
					]));
				}
				if (Array.isArray(quota.windows) && quota.windows.length > 0) {
					const planObj = quota.plan !== null && typeof quota.plan === "object" ? quota.plan : null;
					const due = planDueOf(planObj, t, now);
					nodes.push(h("div", { key: "plan-meta", className: "odgw-row-label odg-plan-meta" }, [
						h("span", { key: "name" }, codingPlanLabelOf(planObj)),
						due.length > 0
							? h("span", { key: "due", className: "odgw-when" }, countdownContent(t, t("sw.resetCardDue"), due, refreshing))
							: null
					]));
				}
				nodes.push(...quota.windows.map((window) => {
						const used = usedPercentOf(window);
						const usedRounded = Math.round(used);
						const tone = usageTone(used);
						const fill = "odgw-fill" + (tone === "ok" ? "" : " " + tone);
						const hasReset = typeof window.resetAt === "number" && window.resetAt > 0;
						return h("div", { key: "w-" + window.id, className: "odg-window" }, [
							h("div", { key: "label", className: "odgw-row-label" }, [
								h("span", { key: "name" }, window.label),
								hasReset
									? h("span", { key: "when", className: "odgw-when" }, countdownContent(t, t("sw.resets"), fmtDuration(window.resetAt - now, t), refreshing))
									: null
							]),
							h("div", { key: "barline", className: "odgw-barline" }, [
								h("div", {
									key: "track",
									className: "odgw-track",
									role: "progressbar",
									"aria-label": window.label,
									"aria-valuemin": 0,
									"aria-valuemax": 100,
									"aria-valuenow": usedRounded
								}, h("span", { className: fill, style: { width: used + "%" } })),
								h("span", { key: "pct", className: "odgw-used" }, [
									h("span", { key: "prefix", className: "odgw-used-prefix" }, t("sw.usedPrefix")),
									h("span", { key: "value", className: "odgw-used-value" }, refreshing
										? h("span", { className: "odgw-spinner", "aria-label": t("loading") })
										: interpolate(t("sw.usedValue"), { pct: usedRounded }))
								])
							])
						]);
					}));
				return h("div", { key: "usage", className: "odg-usage-plain" }, nodes);
			};

			const resetCardsBlock = () => {
				const resetQuota = usage !== null && usage.quota !== null && typeof usage.quota === "object" ? usage.quota : null;
				const hasResetPlan = resetQuota !== null && resetQuota.ok === true && Array.isArray(resetQuota.windows) && resetQuota.windows.length > 0;
				if (resetQuota !== null && resetQuota.ok === true && !hasResetPlan) return null;
				if (resetCards === null) return h("div", { key: "reset-skeleton", className: "odg-skeleton-panel", "aria-hidden": true });
				if (resetCards.ok !== true) return null;
				const list = Array.isArray(resetCards.cards) ? resetCards.cards : [];
				const children = [
					h("div", { key: "head", className: "odgw-resets-line" }, [
						h("span", { key: "label", className: "odgw-resets-label" }, t("sw.resetLabel"))
					])
				];
				if (list.length === 0) children.push(h("div", { key: "none", className: "odg-hint" }, t("sw.resetNone")));
				for (const card of list) {
					children.push(h("div", { key: "card-" + card.id, className: "odg-reset-row" }, [
						h("span", { key: "kind", className: "odg-reset-kind" }, card.label || t("sw.resetLabel")),
						h("div", { key: "meta", className: "odg-reset-meta" }, [
							h("span", { key: "text", className: "odg-reset-text" }, resetCardDueContent(card, t, now, refreshing)),
							h("button", {
								key: "use",
								type: "button",
								className: "odg-btn odg-btn-compact",
								disabled: resetBusy,
									onClick: () => {
										if (typeof window !== "undefined" && typeof window.confirm === "function" && !window.confirm(t("sw.resetConfirm"))) return;
										void useCardReset(card.id);
								}
								}, t("sw.resetUse"))
						])
					]));
				}
					return h("div", { key: "reset-cards", className: "odgw-resets" }, children);
			};

			const planRow = h("div", { key: "plan", className: "odg-usage-plan" }, [
				h("span", { key: "name", className: "odg-usage-plan-name" }, "OpenDesign"),
				h("div", { key: "right", className: "odg-usage-plan-right" }, [
					h("button", {
						key: "refresh",
						type: "button",
						className: "odg-btn odg-btn-compact",
						onClick: () => {
							announceUsageRefreshFor(region);
						}
					}, t("sw.refresh"))
				])
			]);
			const children = [head];
			if (ready) {
				const stack = [planRow, usageBlock(), resetCardsBlock()].filter((node) => node !== null && node !== undefined);
				children.push(h("div", { key: "usage-stack", className: "odg-usage-stack" }, stack));
			}
			return h("div", { className: "odg-station-block", "data-region": region }, children);
		}

		function DualStationCard(props) {
			const t = (props && props.t) || ((key) => key);
			const initialConfig = cardCache.config;
			const [config, setConfig] = react.useState(initialConfig);
			const [loginState, setLoginState] = react.useState(cardCache.loginState);
			const [messages, setMessages] = react.useState(emptyMessageMap);
			const [loggingInRegion, setLoggingInRegion] = react.useState(null);
			const [loggingOutRegion, setLoggingOutRegion] = react.useState(null);
			const [settingStation, setSettingStation] = react.useState(null);
			const loadSeqRef = react.useRef(0);
			const messageTimersRef = react.useRef(emptyMessageMap());
			const messageSeqRef = react.useRef(emptyMessageMap(0));
			const loginStateRef = react.useRef(null);
			loginStateRef.current = loginState;
			const [modelRefreshNonce, setModelRefreshNonce] = react.useState({ cn: 0, inter: 0 });
			const requestModelRefreshFor = react.useCallback((value) => {
				if (value !== "cn" && value !== "inter") return;
				setModelRefreshNonce((current) => ({ ...current, [value]: current[value] + 1 }));
			}, []);

			const showMessage = react.useCallback((slot, text, tone) => {
				if (text === undefined || text === null || text === "") return;
				const seq = ++messageSeqRef.current[slot];
				if (messageTimersRef.current[slot] !== null) clearTimeout(messageTimersRef.current[slot]);
				const normalizedTone = tone === "ok" ? "ok" : tone === "loading" ? "loading" : "err";
				setMessages((current) => ({
					...current,
					[slot]: { text: String(text), tone: normalizedTone }
				}));
				messageTimersRef.current[slot] = setTimeout(() => {
					if (messageSeqRef.current[slot] !== seq) return;
					messageTimersRef.current[slot] = null;
					setMessages((current) => ({ ...current, [slot]: null }));
				}, 5000);
			}, []);

			react.useEffect(() => () => {
				for (const key of Object.keys(messageTimersRef.current)) {
					if (messageTimersRef.current[key] !== null) {
						clearTimeout(messageTimersRef.current[key]);
						messageTimersRef.current[key] = null;
					}
				}
				}, []);

			const reportLoginState = react.useCallback((value, fallbackRegion) => {
				if (value === null || typeof value !== "object") return;
				const targetRegion = value.region === "cn" || value.region === "inter"
					? value.region
					: fallbackRegion === "cn" || fallbackRegion === "inter" ? fallbackRegion : null;
				if (targetRegion === null) return;
				const slot = messageSlotKey("account", targetRegion);
				if (value.state === "error") {
					showMessage(slot, interpolate(t("login.failed"), { msg: String(value.error || "unknown error") }), "err");
				} else if (value.state === "expired" || value.state === "denied") {
					showMessage(slot, interpolate(t(value.state === "denied" ? "login.denied" : "login.expired"), { msg: String(value.error || value.state) }), "err");
				}
			}, [showMessage, t]);

			const applyConfig = (value) => {
					if (value === null || typeof value !== "object") return;
					setConfig(value);
					cardCache.config = value;
			};

			const loadAccountState = react.useCallback(async () => {
				const seq = ++loadSeqRef.current;
				const [configResult, loginResult] = await Promise.all([
					requestJson(API.config),
					requestJson(API.loginStatus)
				]);
				if (seq !== loadSeqRef.current) return;
				const cfg = configResult.json && configResult.json.ok !== false ? configResult.json : null;
				if (cfg !== null) applyConfig(cfg);
				const loginValue = loginResult.json && loginResult.json.ok === true ? loginResult.json : null;
				if (loginValue !== null) {
					setLoginState(loginValue);
					cardCache.loginState = loginValue;
					reportLoginState(loginValue);
				}
			}, [reportLoginState]);

			react.useEffect(() => {
				void loadAccountState();
			}, [loadAccountState]);

			const openAuthorizationPage = (url) => {
				try {
					if (typeof window === "undefined" || typeof window.open !== "function") return false;
					const opened = window.open(url, "_blank", "noopener,noreferrer");
					if (opened !== null && opened !== undefined) {
						try { opened.opener = null; } catch {}
					}
					return true;
				} catch {
					return false;
				}
			};

			const copyAuthorizationLink = async (url) => {
				if (!url) return;
				try {
					if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
						await navigator.clipboard.writeText(url);
					}
				} catch {
					// clipboard may be unavailable; the link remains visible in the browser flow
				}
			};

			const startLoginFor = async (targetRegion) => {
				loadSeqRef.current += 1;
				setLoggingInRegion(targetRegion);
				const { res, json } = await requestJson(API.loginStart, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ region: targetRegion })
				});
				setLoggingInRegion(null);
				if (res.status === 0 || !json || json.ok !== true) {
					showMessage(messageSlotKey("account", targetRegion), interpolate(t("login.failed"), { msg: errorTextOf(res, json) }), "err");
					return;
				}
				setLoginState(json);
				cardCache.loginState = json;
				if (json.url) openAuthorizationPage(json.url);
			};

			const logoutAccountFor = async (targetRegion) => {
				if (typeof window !== "undefined" && typeof window.confirm === "function" && !window.confirm(t("login.logoutConfirm"))) return;
				loadSeqRef.current += 1;
				setLoggingOutRegion(targetRegion);
				const { res, json } = await requestJson(API.logout, {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ region: targetRegion })
				});
				setLoggingOutRegion(null);
				if (res.status === 0 || !json || json.ok !== true) {
					showMessage(messageSlotKey("account", targetRegion), interpolate(t("login.failed"), { msg: errorTextOf(res, json) }), "err");
					return;
				}
				const currentLogin = loginStateRef.current;
				if (currentLogin === null || currentLogin.region === targetRegion) {
					const idle = { state: "idle", region: targetRegion, error: null, account: null, workspaceId: null };
					setLoginState(idle);
					cardCache.loginState = idle;
				}
				await loadAccountState();
				announceUsageRefreshFor(targetRegion);
			};

			const toggleStation = async (targetRegion, nextEnabled) => {
				if (settingStation !== null || config === null) return;
				setSettingStation(targetRegion);
				try {
					const { res, json } = await requestJson(API.config, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ stationRegion: targetRegion, enabled: nextEnabled })
						});
						if (res.status === 0 || !json || json.ok !== true) {
							showMessage(messageSlotKey("account", targetRegion), interpolate(t("region.switchFailed"), { msg: errorTextOf(res, json) }), "err");
							return;
						}
					applyConfig(json);
						announceUsageRefreshFor(targetRegion);
					} catch (error) {
						showMessage(messageSlotKey("account", targetRegion), interpolate(t("region.switchFailed"), { msg: String((error && error.message) || error) }), "err");
				} finally {
					setSettingStation(null);
				}
			};

			const loginPhase = loginState !== null ? loginState.state : "idle";
			const loginCode = loginState !== null ? loginState.userCode : "";
			const loginRegion = loginState !== null && typeof loginState.region === "string" ? loginState.region : null;
			react.useEffect(() => {
				if (loginPhase !== "pending") return undefined;
				let alive = true;
				let inFlight = false;
				let timer = null;
				const schedule = (delay) => {
					if (!alive) return;
					if (timer !== null) clearTimeout(timer);
					timer = setTimeout(() => {
						timer = null;
						void check();
					}, delay);
				};
				const check = async () => {
					if (!alive || inFlight) return;
					inFlight = true;
					const { json } = await requestJson(API.loginStatus + (loginRegion ? "?region=" + encodeURIComponent(loginRegion) : ""));
					inFlight = false;
					if (!alive) return;
					if (!json || json.ok !== true) {
						schedule(1500);
						return;
					}
					setLoginState(json);
					cardCache.loginState = json;
						if (json.state === "approved") {
							await loadAccountState();
							const approvedRegion = json.region === "cn" || json.region === "inter" ? json.region : loginRegion;
							if (approvedRegion) {
								announceUsageRefreshFor(approvedRegion);
								requestModelRefreshFor(approvedRegion);
							}
					} else if (json.state === "pending") {
						schedule(1500);
					} else {
							reportLoginState(json, loginRegion);
					}
				};
				const wake = () => {
					if (!alive || inFlight) return;
					if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
					if (timer !== null) {
						clearTimeout(timer);
						timer = null;
					}
					schedule(0);
				};
				if (typeof document !== "undefined" && typeof document.addEventListener === "function") document.addEventListener("visibilitychange", wake);
				if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("focus", wake);
				schedule(1500);
				return () => {
					alive = false;
					if (timer !== null) clearTimeout(timer);
					if (typeof document !== "undefined" && typeof document.removeEventListener === "function") document.removeEventListener("visibilitychange", wake);
					if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("focus", wake);
				};
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, [loginPhase, loginCode, loginRegion]);

			react.useEffect(() => {
				if (loginPhase === "pending" || loginPhase === "approved") return undefined;
				let alive = true;
				let inFlight = false;
				const reconcile = async () => {
					if (!alive || inFlight) return;
					if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
					inFlight = true;
					const { json } = await requestJson(API.loginStatus);
					inFlight = false;
					if (!alive || !json || json.ok !== true) return;
					const current = loginStateRef.current;
					if (current !== null && (current.state === "pending" || current.state === "approved")) return;
					if (json.state !== "approved" && json.accountConfigured !== true) return;
					setLoginState(json);
					await loadAccountState();
					const reconciledRegion = json.region === "cn" || json.region === "inter" ? json.region : "inter";
					announceUsageRefreshFor(reconciledRegion);
				};
				void reconcile();
				const onVisible = () => { void reconcile(); };
				if (typeof document !== "undefined" && typeof document.addEventListener === "function") document.addEventListener("visibilitychange", onVisible);
				if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("focus", onVisible);
				return () => {
					alive = false;
					if (typeof document !== "undefined" && typeof document.removeEventListener === "function") document.removeEventListener("visibilitychange", onVisible);
					if (typeof window !== "undefined" && typeof window.removeEventListener === "function") window.removeEventListener("focus", onVisible);
				};
				// eslint-disable-next-line react-hooks/exhaustive-deps
			}, [loginPhase]);

			const region = config !== null && config.region === "cn" ? "cn" : "inter";
			const regionStatusOf = (value) => {
				const fromConfig = config !== null && config.regions !== null && typeof config.regions === "object" && config.regions[value] !== null && typeof config.regions[value] === "object"
					? config.regions[value]
					: null;
				const enabled = fromConfig !== null && typeof fromConfig.enabled === "boolean"
					? fromConfig.enabled
					: config !== null && (value === "cn" ? config.cnEnabled === true : config.interEnabled === true);
				if (fromConfig !== null) {
					return { enabled, signedIn: fromConfig.accountConfigured === true, keyConfigured: fromConfig.keyConfigured === true };
				}
				if (config !== null && value === region) {
					return { enabled, signedIn: config.accountConfigured === true, keyConfigured: config.keyConfigured === true };
				}
				return { enabled, signedIn: false, keyConfigured: false };
			};
			const sectionTitle = (key, titleKey) => h("div", { key, className: "odg-section-head" }, [
				h("h3", { key: "text", className: "odg-section-title" }, t(titleKey))
			]);
			const accountSection = h("div", { key: "account", className: "odg-section odg-section-first" }, [
				sectionTitle("title", "login.title"),
				...SIDEBAR_REGIONS.map((value) => {
					const status = regionStatusOf(value);
					const key = value === "cn" ? "region.cn" : "region.inter";
					const rowSignedIn = status.signedIn;
					const rowKeyConfigured = status.keyConfigured;
					const rowEnabled = status.enabled;
					const rowPending = loginState !== null && loginState.state === "pending" && loginState.region === value;
					const rowLoggingIn = loggingInRegion === value;
					const rowLoggingOut = loggingOutRegion === value;
						const badge = config === null
							? { text: t("loading"), className: "odg-badge" }
							: stationAccountBadge(t, value, status);
						const startLabel = rowLoggingIn || rowPending ? t("login.authorizing") : rowSignedIn || rowKeyConfigured ? t("login.restart") : t("login.start");
						const logoutLabel = rowLoggingOut ? t("login.loggingOut") : t("login.logout");
						return h("div", { key: "station-" + value, className: "odg-station-row", "data-region": value }, [
						h("div", { key: "toggle", className: "odg-station-toggle" }, [
							h("button", {
								key: "switch",
								type: "button",
								role: "switch",
								"aria-checked": rowEnabled,
								"aria-label": t(key),
								className: "odg-switch",
								disabled: settingStation !== null || config === null,
								onClick: () => { void toggleStation(value, !rowEnabled); }
							}),
							h("span", { key: "label", className: "odg-usage-toggle-label" }, t(key))
							]),
							h("div", { key: "right", className: "odg-station-right" }, [
								h(StationMessage, { key: "msg", message: messages["account:" + value] }),
								h("span", { key: "badge", className: badge.className, role: "status", "aria-live": "polite" }, badge.text),
							rowPending && rowEnabled && typeof loginState.url === "string" && loginState.url.length > 0
								? h("button", {
									key: "copy-link",
									type: "button",
									className: "odg-btn",
									onClick: () => { void copyAuthorizationLink(loginState.url); }
								}, t("btn.copyLink"))
								: null,
							h("button", {
								key: "start",
								type: "button",
									className: rowSignedIn && rowKeyConfigured ? "odg-btn" : "odg-btn odg-primary",
									disabled: !rowEnabled || rowLoggingIn || rowPending || config === null,
									onClick: () => { void startLoginFor(value); }
								}, stableButtonLabel(startLabel, [t("login.start"), t("login.restart"), t("login.authorizing")])),
								h("button", {
								key: "logout",
								type: "button",
									className: "odg-btn",
									disabled: rowLoggingOut || (!rowSignedIn && !rowKeyConfigured),
									onClick: () => { void logoutAccountFor(value); }
								}, stableButtonLabel(logoutLabel, [t("login.logout"), t("login.loggingOut")]))
							])
					]);
				}),
				h("div", { key: "desc", className: "odg-col" }, [
					h("div", { key: "line1", className: "odg-hint" }, t("login.desc")),
					h("div", { key: "line2", className: "odg-hint" }, t("login.desc2"))
				])
			]);

			const connectionSection = h("div", { key: "connection", className: "odg-section" }, [
				sectionTitle("title", "section.connection"),
				...SIDEBAR_REGIONS.filter((value) => regionStatusOf(value).enabled).map((value) => {
					const status = regionStatusOf(value);
					const slot = messageSlotKey("connection", value);
					return h(StationConnectionPanel, {
						key: value,
						t,
						region: value,
						enabled: status.enabled,
						signedIn: status.signedIn,
						keyConfigured: status.keyConfigured,
						config,
						message: messages[slot],
						onMessage: (text, tone) => showMessage(slot, text, tone)
					});
				})
			]);

			const modelsSection = h("div", { key: "models", className: "odg-section" }, [
				sectionTitle("title", "section.models"),
				...SIDEBAR_REGIONS.filter((value) => regionStatusOf(value).enabled).map((value) => {
					const status = regionStatusOf(value);
					const slot = messageSlotKey("models", value);
					return h(StationModelsPanel, {
						key: value + ":" + String(modelRefreshNonce[value] ?? 0),
						t,
						region: value,
						enabled: status.enabled,
						signedIn: status.signedIn,
						keyConfigured: status.keyConfigured,
						config,
						message: messages[slot],
						onMessage: (text, tone) => showMessage(slot, text, tone)
					});
				})
			]);

			const usageSection = h("div", { key: "usage", className: "odg-section" }, [
				sectionTitle("title", "section.usage"),
				...SIDEBAR_REGIONS.filter((value) => regionStatusOf(value).enabled).map((value) => {
					const status = regionStatusOf(value);
					const slot = messageSlotKey("usage", value);
					return h(StationUsagePanel, {
						key: value,
						t,
						region: value,
						enabled: status.enabled,
						signedIn: status.signedIn,
						keyConfigured: status.keyConfigured,
						config,
						message: messages[slot],
						onMessage: (text, tone) => showMessage(slot, text, tone)
					});
				})
			]);

			if (props && props.view === "summary") return null;
			return h("li", { className: "odg-card" }, [
				accountSection,
				connectionSection,
				modelsSection,
				usageSection
			]);
		}

		class CardErrorBoundary extends react.Component {
			constructor(props) {
				super(props);
				this.state = { error: null };
			}
			static getDerivedStateFromError(error) {
				return { error };
			}
			componentDidCatch(error) {
				if (typeof console !== "undefined" && typeof console.error === "function") {
					console.error("dsh-opendesign-connect settings card failed to render", error);
				}
			}
				render() {
					if (this.state.error !== null && this.state.error !== undefined) {
						return null;
					}
				return this.props.children;
			}
		}

		const inject = ["slots", "locale"];

		function apply(ctx) {
			ctx.effect(() => {
				if (typeof document === "undefined" || document.head === undefined) return undefined;
				const tag = document.createElement("style");
				tag.dataset.plugin = "dsh-opendesign-connect";
				tag.dataset.pluginCss = CSS_ID;
				tag.textContent = CSS_TEXT;
				document.head.appendChild(tag);
				return () => { if (typeof tag.remove === "function") tag.remove(); };
			}, "dsh-opendesign-connect: client styles");
			ctx.effect(() => ctx.locale.register(NS, { zh, en }), "dsh-opendesign-connect: dictionaries");
			const t = ctx.locale.bind(NS);
			const render = (props) => h(CardErrorBoundary, null, h(DualStationCard, { ...(props || {}), t: typeof props?.t === "function" ? props.t : t }));
			ctx.effect(() => {
				ctx.slots.inject("settings.plugin.item", () => ctx.slots.register({
					name: "settings.plugin.item",
					key: "dsh-opendesign-connect"
				}, render));
			}, "dsh-opendesign-connect: settings card registration");
			ctx.effect(() => {
				ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
					name: "plugins.bundle.config",
					key: "dsh-opendesign-connect",
					locale: NS
				}, render));
			}, "dsh-opendesign-connect: bundle configuration registration");
			ctx.effect(() => {
				ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
					name: "sidebar.footer.action",
					id: "dsh-opendesign-connect",
					order: 2,
					label: "OpenDesign Connect",
					locale: NS
				}, SidebarUsage));
			}, "dsh-opendesign-connect: sidebar usage widget");
		}

		exports.apply = apply;
		exports.inject = inject;
		exports.dictionaries = { zh, en };
		exports.__modelSelection = { orderedModelCandidates, modelSelectionMode, modelSelectionTargetIds };
		return module.exports;
	}
});
