// @ts-check
/**
 * DSH host package exports and small fallbacks shared by the adapter and host code.
 * @module dsh-opendesign-connect/compat
 */

import * as dshLlm from "@deepseek-ai/dsh-llm";
import * as dshLaunchEnvironment from "@deepseek-ai/dsh-launch-environment";
import * as dshCredentials from "@deepseek-ai/dsh-credentials";

const NS = "dsh-opendesign-connect";

/**
 * Read a required export from a DSH host package.
 * @param {Record<string, any>} module
 * @param {string} pkg
 * @param {string} name
 */
function hostExport(module, pkg, name) {
	const value = module[name];
	if (value === undefined) throw new Error(`${NS} requires ${pkg}.${name}; update DSH to a compatible release`);
	return value;
}

export const LlmAdapter = /** @type {any} */ (hostExport(dshLlm, "@deepseek-ai/dsh-llm", "LlmAdapter"));
export const LlmError = /** @type {any} */ (hostExport(dshLlm, "@deepseek-ai/dsh-llm", "LlmError"));
export const ReasoningEffortId = /** @type {any} */ (hostExport(dshLlm, "@deepseek-ai/dsh-llm", "ReasoningEffortId"));
export const attributionHeaders = /** @type {any} */ (hostExport(dshLlm, "@deepseek-ai/dsh-llm", "attributionHeaders"));
export const CONTEXT_WINDOW_EXCEEDED_CODE = /** @type {any} */ (hostExport(dshLlm, "@deepseek-ai/dsh-llm", "CONTEXT_WINDOW_EXCEEDED_CODE"));
export const EMPTY_RESPONSE_CODE = /** @type {any} */ (hostExport(dshLlm, "@deepseek-ai/dsh-llm", "EMPTY_RESPONSE_CODE"));
export const QUOTA_EXCEEDED_CODE = /** @type {any} */ (hostExport(dshLlm, "@deepseek-ai/dsh-llm", "QUOTA_EXCEEDED_CODE"));
export const isContextWindowExceededError = /** @type {any} */ (hostExport(dshLlm, "@deepseek-ai/dsh-llm", "isContextWindowExceededError"));
export const isQuotaExceededError = /** @type {any} */ (hostExport(dshLlm, "@deepseek-ai/dsh-llm", "isQuotaExceededError"));
export const launchEnvironmentOf = /** @type {any} */ (hostExport(dshLaunchEnvironment, "@deepseek-ai/dsh-launch-environment", "launchEnvironmentOf"));
export const credentialRef = /** @type {any} */ (hostExport(dshCredentials, "@deepseek-ai/dsh-credentials", "credentialRef"));

export const INVALID_CREDENTIAL_CODE = typeof dshLlm.INVALID_CREDENTIAL_CODE === "string" ? dshLlm.INVALID_CREDENTIAL_CODE : "INVALID_CREDENTIAL";

const LEGAL_API_KEY = /^[\x21-\x7E]+$/;

/**
 * Validate an API key: trim whitespace and reject blank or header-unsafe values.
 * @param {unknown} raw
 * @param {string} pkg
 * @param {string} ref
 * @returns {string}
 */
export function legacyAssertUsableApiKey(raw, pkg, ref) {
	const value = typeof raw === "string" ? raw.trim() : "";
	if (value.length === 0) {
		throw new LlmError(`${pkg}: the API key resolved from ${ref} is blank; set ${ref} to the raw key`, INVALID_CREDENTIAL_CODE);
	}
	if (!LEGAL_API_KEY.test(value)) {
		throw new LlmError(`${pkg}: the API key resolved from ${ref} contains characters an HTTP header cannot carry`, INVALID_CREDENTIAL_CODE);
	}
	return value;
}

export const assertUsableApiKey = typeof dshLlm.assertUsableApiKey === "function" ? dshLlm.assertUsableApiKey : legacyAssertUsableApiKey;

export const ToolCallId = typeof dshLlm.ToolCallId === "function" ? dshLlm.ToolCallId : (/** @param {string} id */ (id) => id);
