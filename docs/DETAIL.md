# OpenDesign Connect — Detailed Guide

OpenDesign Connect is an unofficial DSH community plugin that connects OpenDesign's China and International stations to DeepSeek Harness. The plugin does not collect any user data; credentials and runtime data stay on the local computer.

## Stations

| Station | ID | Control plane | Default model gateway | Activation page |
|---|---|---|---|---|
| International | `inter` | `https://amr-api.open-design.ai` | `https://amr-link.open-design.ai/v1` | `https://open-design.ai/cloud/cli/activate` |
| China | `cn` | `https://api.opendesign.cn` | `https://api.opendesign.cn/v1` | `https://go.opendesign.cn/cloud/cli/activate` |

- The China and International stations are enabled, signed in, signed out, and managed independently. Their credentials, model preferences, and usage caches are isolated.
- Both stations are disabled by default on first use and can be enabled separately with `cnEnabled` and `interEnabled`.
- `cnBaseURL` and `interBaseURL` override each station's model gateway address.

## Account and credentials

- Sign-in uses device authorization: call `POST /api/v1/cli/device-authorizations` on the control plane, open the activation page in the browser, and poll `GET /api/v1/cli/device-authorizations/{deviceId}/token` for the control key and runtime key.
- After sign-in, `GET /api/v1/workspaces/current` returns the account's current `workspaceId`.
- Keys are stored in DSH's credentials service, never in plugin settings, and are never returned to the browser:
  - International control key: `OPENDESIGN_GO_CONTROL_KEY`
  - International runtime key: `OPENDESIGN_GO_RUNTIME_KEY` (the reference name can be customized with `apiKeyEnv`)
  - China control key: `OPENDESIGN_GO_CN_CONTROL_KEY`
  - China runtime key: `OPENDESIGN_GO_CN_RUNTIME_KEY`
- Signing out clears that station's control and runtime keys, account email, and `workspaceId`, and drops that station's catalog, multiplier, and usage caches.

## Providers and model picker

- Each station exposes up to two providers:
  - Coding Plan provider: `opendesign-go-cn` (China) and `opendesign-go-inter` (International), derived from the `providerRoute` root name.
  - API wallet provider: `opendesign-go-cn-api` (China) and `opendesign-go-inter-api` (International).
- The API wallet provider is registered only when the account has both Coding Plan usage windows and a non-zero API wallet balance. With only a wallet balance, the default provider is shown as `OpenDesign API 国内站` / `OpenDesign API 国际站`. When the API wallet balance is 0, no API provider is offered.
- The model catalog merges these sources:
  - The gateway's live model list at `{baseURL}/models` (authenticated)
  - International public pricing at `https://open-design.ai/pricing/plans.json`
  - China public plans at `https://api.opendesign.cn/api/v1/public/cn/go-plans`
  - China API wallet prices at `https://api.opendesign.cn/api/v1/public/model-prices`
- The gateway decides which models exist and their capabilities such as context window, default output budget, input modalities, and reasoning. The pricing catalog adds names, model types, and plan availability. Media models are catalogued but excluded from the chat model picker.
- The official maximum output is read separately from OpenDesign's public model catalog pages: refreshing models reads each page's "Max Output" value (for example 393,216 for DeepSeek V4.1 Flash) and writes it to the enabled model entry's `maxTokens`. The China and International stations use the same model-level specs; the gateway's `/v1/models` `max_completion_tokens` / `metadata.output_budget` is a default output budget, not the model maximum, and models without a public page keep that budget as a fallback.
- Model preferences are saved separately per station (`models` for International, `cnModels` for China). Only enabled models are written to the profile config, as complete entries whose presence means enabled; disabling a model removes its entry completely. Reasoning-level selections live in `selectedEfforts`, and default reasoning levels live in `defaultEffort`. When `modelSource` is `catalog`, all live models are offered; when it is `selected`, only models in the saved list are offered. A fresh configuration starts with `selected` and an empty list, so no models are enabled initially.
- Each model entry can also store a per-model default reasoning level in `defaultEffort`. Without an explicit choice, the plugin presets the highest selected level (max when available, otherwise xhigh/high/medium/low/minimal). The effort menu provides an exclusive default switch for every reasoning level; selecting one makes new model pickers default to that level when it remains selected.
- After a successful account sign-in, the plugin automatically runs one model refresh for the approved station. Clicking outside the reasoning-level menu closes it.
- Availability checks can test each model individually, including disabled models, and report available, unavailable, or no response. Model calls use the configured retry count, request timeout, and streaming timeout.
- Refreshing models re-fetches the live model list and with it each model's reasoning levels. The reasoning-level button is disabled during refresh/check/save and enabled for every model whose availability result is available, regardless of its switch state.
- When the gateway declares only a default `reasoning_effort` and no supported list, reasoning levels fall back to the published family values: low/medium/high, plus max for DeepSeek and Kimi; Qwen's off value maps to the picker's off state.
- After availability checks complete, models are ordered as available, no response, then unavailable, with each group sorted alphabetically by model name. The summary row provides a button cycling through select available, select all, and select none.
- The latest ordering per station is cached in `$DSH_HOME/dsh-opendesign-connect/model-order.json`; the next visit shows it until fresh availability results arrive, then re-sorts if models or availability labels changed.
- Multiplier display: the API wallet multiplier is read first from `multiplier` on live models or in the pricing catalog; for China it comes from `apiWalletRate.multiplier` in `model-prices`; for International it comes from `creditMultiplier` in `plans.json`. No badge is shown when no multiplier is available.

## Quota and usage

- Opening the plugin UI automatically tests the connection and refreshes models. Refreshing models re-fetches the live model list, the pricing catalog, the official model maximum outputs, and the China `model-prices` document, and writes the official `maxTokens` back to the corresponding station's configuration.
- Usage data comes from the control plane:
  - `GET /api/v1/workspaces/{workspaceId}/billing/preflight`: Coding Plan rolling windows (for example the 5-hour window), plan tier, and API wallet balance
  - `GET /api/v1/workspaces/{workspaceId}/billing/summary`: subscription status, renewal time, and balance fallback
- The UI shows Coding Plan window usage, API wallet balance, plan expiry or renewal time, and reset-card information together. China amounts use `¥`; International amounts use `$`.
- The model catalog is cached for about 5 minutes and usage for about 60 seconds; manual refresh forces a new read.
- Reset cards are read from `GET /api/v1/reset-cards?limit=100&tab=available`, showing the available count and nearest expiry. Clicking **Use** asks for confirmation, then calls `POST /api/v1/reset-cards/{cardId}/use` with `operationId` and `workspaceId`, and confirms the result through `GET /api/v1/reset-operations/{operationId}`.
- Before spending a reset card, a pending record is written to the local file `$DSH_HOME/dsh-opendesign-connect/reset-pending.json` (default `~/.dsh/dsh-opendesign-connect/reset-pending.json`, mode `0600`) for recovery and to avoid spending twice.

## Interface

- The `OpenDesign Connect` settings card shows Connection, Models, and Quota and usage per station. Main rows are ordered as `OpenDesign` with a refresh button, `API钱包` with the balance, `Coding Plan · xx` with expiry, usage windows, and reset cards.
- While refreshing, percentages, API amounts, and the duration part of plan, window, and reset-card countdowns show a loading state; the reset-card button stays labeled **Use**.
- The sidebar shows a usage overview per station with quick refresh; `cnShowUsage` and `interShowUsage` control sidebar visibility for each station.
- Temporary messages appear at the top-right of the corresponding station section and disappear after about 5 seconds.

## Commands

- `/opendesign-connect-refresh`: force-fetch the current station's live models and update the model picker.
- `/opendesign-connect-usage`: print the current station's Coding Plan window usage and the number of available reset cards.

## Local data and privacy

- The plugin contains no telemetry, analytics, tracking, or browser storage code (no `localStorage`, `sessionStorage`, `indexedDB`, or cookies).
- All network requests go only to OpenDesign's official sites and local DSH addresses.
- Settings and model preferences live in DSH profile settings; credentials live in DSH's credentials service; the pending reset-card record and `model-order.json` live in `$DSH_HOME/dsh-opendesign-connect/`.
- When the plugin is uninstalled (DSH emits `plugin-manager/operation` with reason `remove` and phase `started`, or disposal finds the plugin absent from the profile's dependencies), it removes the plugin's saved configuration row from the profile patch (including provider and model preferences), both stations' control and runtime key references (including a custom `apiKeyEnv`), the pending reset-card record, the model order cache, and in-memory caches; its model providers are unregistered when the plugin unloads. Normal restarts, disabling, or reloads do not trigger cleanup.

## Network endpoints

- International: `amr-api.open-design.ai`, `amr-link.open-design.ai`, `open-design.ai`
- China: `api.opendesign.cn`, `go.opendesign.cn`
- Local DSH: `127.0.0.1` (local routes only)

## Local HTTP routes

These routes are registered under `/dsh-opendesign-connect/` for the plugin's own settings card and sidebar:

| Route | Purpose |
|---|---|
| `GET /models-info` | Read the current station's model catalog and preferences; `region` selects the station, `force=1` refreshes |
| `POST /test` | Test the model gateway connection and key |
| `POST /models-update` | Save model preferences and `modelSource` |
| `POST /model-toggle` | Enable or disable one model |
| `POST /models-check` | Test model availability one by one |
| `POST /model-order` | Remember the model display order for the next visit |
| `GET/POST /config` | Read or save plugin settings; writes require a same-origin request |
| `GET /usage` | Read the current station's quota and wallet balance; `region` selects the station, `force=1` refreshes |
| `GET /reset-cards` | Read available reset cards for the current station |
| `POST /reset-cards/use` | Spend one reset card |
| `POST /login/start` | Start device authorization sign-in |
| `GET /login/status` | Read sign-in status |
| `POST /login/cancel` | Cancel sign-in |
| `POST /logout` | Sign out and clear that station's account data |
| `GET /client.js` | Serve the browser-side plugin script |
