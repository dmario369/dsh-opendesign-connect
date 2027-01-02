# OpenDesign Connect 详细说明

OpenDesign Connect 是一个非官方 DSH 社区插件，用于将 OpenDesign 国内站与国际站接入 DeepSeek Harness。插件不收集任何用户数据，凭据与运行数据均保存在本机。

## 站点

| 站点 | 标识 | 控制面 | 默认模型网关 | 授权页 |
|---|---|---|---|---|
| 国际站 | `inter` | `https://amr-api.open-design.ai` | `https://amr-link.open-design.ai/v1` | `https://open-design.ai/cloud/cli/activate` |
| 国内站 | `cn` | `https://api.opendesign.cn` | `https://api.opendesign.cn/v1` | `https://go.opendesign.cn/cloud/cli/activate` |

- 国内站与国际站可独立启用、登录、退出和管理，凭据、模型偏好与用量缓存互相隔离。
- 首次使用时两个站点默认都不启用，可分别通过 `cnEnabled`、`interEnabled` 启用。
- `cnBaseURL`、`interBaseURL` 可覆盖各站点的模型网关地址。

## 账号与凭据

- 使用设备授权登录：调用控制面 `POST /api/v1/cli/device-authorizations` 获取设备授权信息，在浏览器打开授权页，插件轮询 `GET /api/v1/cli/device-authorizations/{deviceId}/token` 获取控制密钥与推理密钥。
- 登录后读取 `GET /api/v1/workspaces/current` 获取当前账号的 `workspaceId`。
- 凭据写入 DSH credentials 服务，不写入插件设置，也不会返回给浏览器：
  - 国际站控制密钥：`OPENDESIGN_GO_CONTROL_KEY`
  - 国际站推理密钥：`OPENDESIGN_GO_RUNTIME_KEY`（可通过 `apiKeyEnv` 自定义引用名）
  - 国内站控制密钥：`OPENDESIGN_GO_CN_CONTROL_KEY`
  - 国内站推理密钥：`OPENDESIGN_GO_CN_RUNTIME_KEY`
- 退出登录会清除对应站点的控制密钥与推理密钥、账号邮箱、`workspaceId`，并清理该站点的目录、倍率与用量缓存。

## 供应商与模型选择器

- 每个站点最多提供两个供应商：
  - Coding Plan 供应商：`opendesign-go-cn`（国内站）与 `opendesign-go-inter`（国际站），由 `providerRoute` 根名称生成。
  - API 钱包供应商：`opendesign-go-cn-api`（国内站）与 `opendesign-go-inter-api`（国际站）。
- API 钱包供应商仅在账户同时存在 Coding Plan 订阅窗口和可用 API 钱包余额时注册；仅有钱包余额时使用默认供应商并显示为 `OpenDesign API 国内站` / `OpenDesign API 国际站`；API 钱包余额为 0 时不提供 API 供应商。
- 模型目录由以下来源合并：
  - 网关实时模型列表 `{baseURL}/models`（需要认证）
  - 国际站公开定价 `https://open-design.ai/pricing/plans.json`
  - 国内站公开套餐 `https://api.opendesign.cn/api/v1/public/cn/go-plans`
  - 国内站 API 钱包价格 `https://api.opendesign.cn/api/v1/public/model-prices`
- 网关决定模型是否存在、上下文窗口、默认输出预算、输入模态、推理能力等能力信息；定价目录补充名称、模型类型与套餐可用性；媒体模型会记录在目录中，但不进入聊天模型选择器。
- 每个站点独立保存模型偏好（国际站 `models`，国内站 `cnModels`）。profile 配置中只写入已启用模型的完整条目，条目存在即表示启用；关闭模型会整条删除。推理等级选择保存在 `selectedEfforts` 中，默认推理等级保存在 `defaultEffort` 中。`modelSource` 为 `catalog` 时提供全部实时模型；为 `selected` 时只提供已保存列表中的模型。首次使用的默认值为 `selected` 且模型列表为空，因此初始不会启用任何模型。
- 每个模型条目还可以在 `defaultEffort` 中保存默认推理等级。默认推理等级取当前已选推理等级中的最高级（按 `max` > `xhigh` > `high` > `medium` > `low` > `minimal` 优先级，有 `max` 选 `max`，没有 `max` 选 `xhigh`，依此类推）；手动设置的 `defaultEffort` 优先于默认最高级。编辑推理等级菜单为每个等级提供互斥的“默认”开关；开启某一等级后，插件将其作为该模型的默认推理等级下发，且该等级保持选中。推理档位与请求输出上限字段相互独立，默认最高推理档下请求仍不指定输出上限。
- 请求输出长度由网关处理：发往 OpenAI 兼容网关的请求体不指定输出上限（wire 在 `onPayload` 阶段保持 `max_tokens` / `max_completion_tokens` 字段省略），由网关按模型自身能力决定输出。上层调用显式传入的 `maxTokens` 参数会照常透传；`anthropic-messages` 协议因接口要求 `max_tokens` 必填而携带模型输出容量值。
- 账号登录成功后，插件会立即对登录站点自动执行一次刷新模型；点击推理等级菜单外部区域会关闭该菜单。
- 模型可用性测试可逐个检测模型（包括当前停用的模型），显示可用、不可用或无响应。模型调用使用配置中的重试次数、请求超时与流式超时。
- 点击刷新模型会重新拉取实时模型列表及其推理等级；刷新、检测或保存期间“编辑推理等级”按钮不可点击，只要可用性检测结果为“可用”，无论模型开关是否启用都可编辑推理等级。
- 当网关只给出默认 `reasoning_effort` 而没有支持列表时，推理等级回退为官方公布的系列取值：DeepSeek 与 Kimi 为 low/medium/high/max，GLM 与 Qwen 为 low/medium/high；Qwen 的 off 值对应选择器中的关闭状态。
- 刷新完成可用性检测后，模型列表按“可用 → 无响应 → 不可用”排序，同组内按模型名称字母排序；汇总行提供按钮，按“全选可用 → 全选所有 → 全不选”循环切换。
- 每个站点最近一次的模型顺序缓存在 `$DSH_HOME/dsh-opendesign-connect/model-order.json`；下次进入先按该顺序显示，待新的可用性结果返回后，如模型或可用性标签有变化再重新排序。
- 倍率显示：API 钱包倍率优先读取实时模型或定价目录中的 `multiplier`；国内站从 `model-prices` 的 `apiWalletRate.multiplier` 读取；国际站从 `plans.json` 的 `creditMultiplier` 读取；没有倍率时不显示倍率标签。

## 额度与用量

- 进入插件界面会自动测试连接并刷新模型；刷新模型会重新拉取实时模型列表、定价目录以及国内站 `model-prices`。
- 额度数据来自控制面：
  - `GET /api/v1/workspaces/{workspaceId}/billing/preflight`：Coding Plan 滚动窗口（如 5 小时等窗口）、套餐 tier、API 钱包余额
  - `GET /api/v1/workspaces/{workspaceId}/billing/summary`：套餐状态、续费时间与余额补充
- 界面同时展示 Coding Plan 窗口用量、API 钱包余额、套餐到期或续费时间，以及重置卡信息。国内站金额使用 `¥`，国际站使用 `$`。
- 模型目录缓存约 5 分钟，用量缓存约 60 秒；手动刷新会强制重新读取。
- 重置卡通过 `GET /api/v1/reset-cards?limit=100&tab=available` 读取，显示可用数量与最近到期时间。点击「使用」后需确认，再调用 `POST /api/v1/reset-cards/{cardId}/use`（携带 `operationId` 与 `workspaceId`），并通过 `GET /api/v1/reset-operations/{operationId}` 确认结果。
- 使用重置卡前，待处理记录会写入本机 `$DSH_HOME/dsh-opendesign-connect/reset-pending.json`（默认 `~/.dsh/dsh-opendesign-connect/reset-pending.json`，文件权限 `0600`），用于异常恢复并避免重复使用。

## 界面

- 设置页中的 `OpenDesign Connect` 卡片按站点显示连接、模型、额度与用量。主要行顺序为：`OpenDesign` 与刷新按钮、`API钱包` 与余额、`Coding Plan · xx` 与到期时间、额度窗口、重置卡。
- 刷新期间，百分比、API 金额以及套餐、窗口和重置卡倒计时中的时长部分显示加载状态；重置卡按钮固定为「使用」。
- 侧边栏显示各站点用量概览，支持快捷刷新；`cnShowUsage`、`interShowUsage` 控制对应站点是否显示在侧边栏。
- 临时提示显示在对应站点区块右上角，约 5 秒后自动消失。

## 命令

- `/opendesign-connect-refresh`：强制拉取当前站点实时模型并更新模型选择器。
- `/opendesign-connect-usage`：输出当前站点 Coding Plan 窗口用量与可用重置卡数量。

## 本机数据与隐私

- 插件不包含遥测、埋点、统计或浏览器本地存储代码（不使用 `localStorage`、`sessionStorage`、`indexedDB` 或 Cookie）。
- 所有网络请求仅发往 OpenDesign 官方站点与本地 DSH 地址。
- 设置与模型偏好保存在 DSH profile 设置中；凭据保存在 DSH credentials 服务中；待处理重置卡记录与 `model-order.json` 保存在 `$DSH_HOME/dsh-opendesign-connect/` 本机目录中。
- 卸载插件时（DSH 触发 `plugin-manager/operation` 的 `remove` 且阶段为 `started`，或插件销毁时检测到本插件不在 profile 的依赖列表中），自动移除 profile 补丁中本插件保存的配置行（包括供应商与模型偏好）、两站控制密钥与推理密钥引用（含自定义 `apiKeyEnv`）、待处理重置卡记录、模型顺序缓存以及内存缓存；插件的模型供应商随插件卸载自动注销。普通重启、停用或重载不会触发清理。

## 网络端点

- 国际站：`amr-api.open-design.ai`、`amr-link.open-design.ai`、`open-design.ai`
- 国内站：`api.opendesign.cn`、`go.opendesign.cn`
- 本地 DSH：`127.0.0.1`（仅本地路由）

## 本地 HTTP 路由

以下路由均由插件在 `/dsh-opendesign-connect/` 下注册，供插件自己的设置页与侧边栏使用：

| 路由 | 说明 |
|---|---|
| `GET /models-info` | 读取当前站点模型目录与偏好，`region` 指定站点，`force=1` 强制刷新 |
| `POST /test` | 测试模型网关连接与密钥可用性 |
| `POST /models-update` | 保存模型偏好与 `modelSource` |
| `POST /model-toggle` | 启用或停用单个模型 |
| `POST /models-check` | 逐个测试模型可用性 |
| `POST /model-order` | 记录模型显示顺序，供下次进入时恢复 |
| `GET/POST /config` | 读取或保存插件设置；写操作校验同源请求 |
| `GET /usage` | 读取当前站点额度与钱包余额，`region` 指定站点，`force=1` 强制刷新 |
| `GET /reset-cards` | 读取当前站点可用重置卡 |
| `POST /reset-cards/use` | 使用一张重置卡 |
| `POST /login/start` | 开始设备授权登录 |
| `GET /login/status` | 查询登录状态 |
| `POST /login/cancel` | 取消登录 |
| `POST /logout` | 退出登录并清理该站点账号数据 |
| `GET /client.js` | 提供浏览器端插件脚本 |
