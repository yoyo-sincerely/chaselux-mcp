# ChaseLux MCP（追光API · `chaselux-mcp`）

追光API（ChaseLux，<https://chaselux.com>）的只读 MCP server MVP：让 Claude Code、Codex 等支持 MCP 的客户端直接查询**公开模型清单与实时公开定价**，并获取 Claude Code / Codex / Gemini 的最小接入配置。

- 运行形态：本地 stdio，JSON-RPC 2.0，newline-delimited JSON
- 依赖：零依赖，Node.js >= 18.17
- 数据来源：公开接口 `https://chaselux.com/api/v1/model-plaza`
- 不需要 API Key；不读取账户、余额、用量；不写文件；不执行外部命令（仅发起 HTTP GET）
- 状态：**MVP 0.1.0；公开仓库已建立，npm 尚未发布**。发布进度见 [发布清单](#发布清单)。

## 工具

| 工具 | 作用 | 参数 |
|---|---|---|
| `list_models` | 返回当前公开模型清单（紧凑索引）：分组、分组倍率、每个模型所在分组；按平台/关键词过滤 | `platform?`、`keyword?` |
| `get_model_price` | 按模型 ID 返回所有公开命中的分组、倍率与**原始** `pricing` / `official_pricing` 字段；精确匹配优先，其次子串 | `model`（必填）、`platform?`、`limit?`（1–100，默认 20） |
| `get_setup_info` | 返回 Base URL、文档/价格页链接，以及 Claude Code / Codex / Gemini CLI / OpenAI 兼容客户端的最小配置（仅占位符） | `client?`（`claude-code`、`codex`、`gemini-cli`、`openai-compatible`） |

三个工具都标记为只读（`readOnlyHint: true`、`destructiveHint: false`、`idempotentHint: true`、`openWorldHint: true`）。

### 示例

```json
// tools/call get_model_price
{ "name": "get_model_price", "arguments": { "model": "claude-opus-5" } }
```

返回结构（以下为 2026-12-15 某次实时响应的结构示例；分组、倍率与数值都会变化，实际以调用结果为准）：

```json
{
  "source": "https://chaselux.com/api/v1/model-plaza",
  "fetched_at": "2026-12-15T07:35:39.880Z",
  "cached": false,
  "query": { "model": "claude-opus-5", "platform": null },
  "match": "exact",
  "total_matches": 7,
  "truncated": false,
  "note": "Fields are passed through verbatim ...",
  "matches": [
    {
      "group": {
        "id": 33,
        "name": "Claude-Kiro丨0.12x",
        "platform": "anthropic",
        "rate_multiplier": 0.12,
        "peak_rate_enabled": false,
        "peak_rate_multiplier": 1,
        "image_rate_multiplier": 1,
        "video_rate_multiplier": 1,
        "long_context_pricing_enabled": true,
        "is_exclusive": false
      },
      "model": {
        "name": "claude-opus-5",
        "platform": "anthropic",
        "pricing": { "billing_mode": "token", "input_price": 0.000005, "output_price": 0.000025, "intervals": [] },
        "official_pricing": { "input_price": 0.000005, "output_price": 0.000025 }
      }
    }
  ]
}
```

（上面为便于阅读省略了部分分组/定价字段；实际响应保留 API 的完整字段，`group` 中仅移除 `models` 数组。）

## 安装与运行

### 本地运行（当前可用方式）

需要 Node.js >= 18.17（零 npm 依赖，无需 `npm install`）：

```bash
node src/server.js
```

或 `npm start`。服务从 stdin 读取 JSON-RPC，向 stdout 写响应；日志只写 stderr。

### npm 发布后

```bash
npx -y chaselux-mcp
```

> 包名 `chaselux-mcp` 已确认在 npm registry 可用（2026-12-15 查询返回 404）；但本机 `npm whoami` 未登录（ENEEDAUTH），因此**尚未执行 `npm publish`**，上面的 `npx` 命令在发布前不可用。

### 接入客户端

**Claude Code**

```bash
# 本地路径（把路径换成你的实际位置）
claude mcp add chaselux -- node /absolute/path/to/chaselux-mcp/src/server.js

# npm 发布后
claude mcp add chaselux -- npx -y chaselux-mcp
```

**Codex**（`~/.codex/config.toml`，Windows：`%USERPROFILE%\.codex\config.toml`）

```toml
[mcp_servers.chaselux]
command = "node"
args = ["/absolute/path/to/chaselux-mcp/src/server.js"]
# npm 发布后：
# command = "npx"
# args = ["-y", "chaselux-mcp"]
```

**Claude Desktop / 其他 JSON 配置客户端**

```json
{
  "mcpServers": {
    "chaselux": {
      "command": "node",
      "args": ["/absolute/path/to/chaselux-mcp/src/server.js"]
    }
  }
}
```

不需要在配置里写任何 API Key 或环境变量。

### 环境变量（全部可选）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `CHASELUX_BASE_URL` | `https://chaselux.com` | 只允许 `http(s)` 绝对地址；不允许 userinfo、query、fragment；可带路径前缀（反代场景）。仅允许 http 用于本地测试。 |
| `CHASELUX_TIMEOUT_MS` | `10000` | 单次 HTTP 超时，范围 100–60000；非法值回退默认值并在 stderr 警告。 |
| `CHASELUX_CACHE_TTL_MS` | `30000` | 进程内 model-plaza 响应缓存，范围 0–3600000；`0` 关闭缓存。 |

## 价格字段与单位（重要）

工具**不转换单位、不四舍五入、不改写字段名**。以下说明来自对公开 JSON 与仓库源码的核对（2026-12-15）：

- 公开接口返回 `{ "code": 0, "message": "success", "data": { "description": "...", "groups": [...] } }`，分组在 `data.groups`，模型在 `group.models`。
- 每个模型有 `pricing` 与 `official_pricing`；`pricing.billing_mode` 实测有 `token`、`image`、`per_request` 三种。截图时（2026-12-15 15:31）共 29 组 / 266 行模型 / 92 个唯一模型 ID；同日 15:35 实时冒烟时已变为 30 组（站点正在更新分组），**不要硬编码组数、模型数或倍率**。
- 源码核对结论：这些价格是**每 token 的美元基础价**（`input_price: 0.000005` 即 $5 / 1M token）。前端显示时按每 1M token 展示，并在 `ModelMarketGrid.vue` 里用 `base × 有效分组倍率`（`official_pricing` 优先，缺省时用 `pricing`）估算展示价；`utils/pricing.ts` 注释明确为 per-token USD。API 本身没有附带单位字段，所以这里的“美元/每 token”是**根据源码与官方目录推断**，不是 API 字段声明。
- 实际计费还会叠加分组字段：`rate_multiplier`（或登录用户的 `user_rate_multiplier`，本 MCP 匿名请求拿不到）、`peak_rate_enabled/peak_start/peak_end/peak_rate_multiplier`（分时倍率，若有 `time_pricing` 则按其时段倍率）、`image_rate_independent/image_rate_multiplier`、`video_rate_independent/video_rate_multiplier`、`long_context_pricing_enabled` 与 `pricing.intervals`（上下文阶梯）。`per_request_price` 仅对按次/图片类计费有值，`null` 表示未配置。
- 歧义提示：`pricing` 与 `official_pricing` 同为每 token 基础价但来源/口径不同（前者是渠道/分组模型定价解析结果，后者是官方参考价，来自计费目录/LiteLLM 与内置兜底）；站点展示优先用 `official_pricing × 倍率`，缺省用 `pricing × 倍率`。因此 **`get_model_price` 只负责原样展示，最终扣费以追光API 控制台账单为准**。如两者数值不同，不要自行把任意一方当作最终价。
- `list_models` 为了控制上下文体积**故意不返回价格**，只返回分组/倍率/模型清单；需要价格时调用 `get_model_price`。
- 价格与倍率是动态数据，本 README 不承诺“最低倍率”或任何固定价格；本 MCP 代码与文案不写死价格数字。

## `get_setup_info` 的核实来源

以下内容核对自仓库内公开前端源码（2026-12-15），并对应线上页面 <https://chaselux.com/docs/beginner-guide> 与密钥页「使用密钥」生成器：

- Claude Code：`frontend/src/content/beginnerGuide/zh.ts`（`ANTHROPIC_BASE_URL` + `ANTHROPIC_AUTH_TOKEN`）与 `frontend/src/components/keys/UseKeyModal.vue`（站点根地址、`~/.claude/settings.json`、可选 `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`）。Base URL：`https://chaselux.com`。
- Codex：`UseKeyModal.vue` 中 OpenAI/Codex 生成器使用 `apiBase`（`https://chaselux.com/v1`）、`wire_api = "responses"`；`Auth mode` 默认为 `api-key`。为不把密钥写进配置文件，`get_setup_info` 采用新手引导里的 `env_key` + `requires_openai_auth = false` 写法，并把 `base_url` 换成生成器的 `/v1` 地址。**这是两处公开来源的组合**；控制台「使用密钥」弹窗生成的 `config.toml` 可能带额外的 `model_catalog_url`、`experimental_bearer_token` 等字段，以弹窗生成结果为准。
- Gemini CLI：`UseKeyModal.vue` 的 Gemini 生成器使用 `GOOGLE_GEMINI_BASE_URL`、`GEMINI_API_KEY`、`GEMINI_MODEL`，Base URL 为站点根地址 `https://chaselux.com`（不追加 `/v1beta`；`/v1beta` 仅用于其 OpenCode 配置分支）。
- OpenAI 兼容客户端：新手引导使用根地址，客户端要求 `/v1` 时填 `https://chaselux.com/v1`；工具里统一给出 `/v1`。
- 所有示例只含占位符 `YOUR_CHASELUX_API_KEY`，不含真实密钥。这个 MCP 自身任何时候都不需要密钥。

> 说明：`/models/` 下的模型 SEO 页在本次核对时返回 401，因此工具只引用已确认返回 200 的页面链接（首页、`/model-plaza`、`/docs/beginner-guide`、`/keys`）；`/keys` 需登录。

## 协议与错误处理

支持 JSON-RPC 方法：`initialize`、`notifications/initialized`、`ping`、`tools/list`、`tools/call`；兼容 JSON-RPC 批量请求。`initialize` 会回显客户端请求的日期型 `protocolVersion`（无有效版本时回退 `2025-06-18`）。

错误语义：

- 协议错误：`-32700`（JSON 解析失败）、`-32600`（非法请求）、`-32601`（未知方法）、`-32602`（参数结构非法/未知工具）、`-32603`（兜底内部错误）。
- 工具执行错误（网络失败、HTTP 4xx/5xx、非 JSON 响应、JSON 结构不符、API `code != 0`、超时、参数校验失败、模型不存在前的参数缺失等）返回 `tools/call` 结果中的 `isError: true`，文案会说明原因与下一步（检查网络/代理、`CHASELUX_BASE_URL`、重试等）。模型查不到不属于协议错误，返回 `match: "none"` 与 `message`。
- 超时默认 10s（可调），超时后服务仍可继续处理其他请求。
- 网络失败不会使进程退出；stderr 只写诊断日志，stdout 只有 JSON-RPC 行。

## 明确未实现

- **余额 / 用量查询：未实现**。它们需要用户的账户登录态或 API Key，公开的 model-plaza 不提供这些数据；本次没有找到可匿名稳定调用的余额/用量 endpoint，因此**没有编造或猜测任何 endpoint**，也不索取密钥。仓库里另有平台自带的远程 OAuth MCP（见 `docs/mcp.md`），与本 MVP 无关，本 MVP 也未接入。
- 无任何写操作（购买、改价、改配置、发请求），不访问账户信息。
- 无远程 HTTP/SSE 传输，仅本地 stdio。
- 未实现模型可用性探测、上游真实报价、汇率换算；`get_setup_info` 是静态快照（2026-12-15），不随站点文案实时变化。

## 安全与隐私

- 不读取、不发送 API Key；请求只有 `GET {base}/api/v1/model-plaza`，不发送 Cookie/Authorization。
- 不写文件、不执行外部命令、不启动子进程；运行时唯一的 I/O 是 stdio 与一次 HTTPS GET（版本号以常量形式内置，运行时甚至不读 `package.json`）。
- 无遥测、无第三方服务。
- 缓存只在进程内存中，默认 30s；进程退出即丢失。

## 测试

```bash
npm test        # 9 个离线测试：本地 mock HTTP + 真实 stdio 子进程，覆盖协议、工具、错误、超时、缓存
npm run test:live   # 真实访问 https://chaselux.com 的冒烟测试
```

测试覆盖：`initialize` / `notifications/initialized` / `tools/list` / `tools/call`、JSON-RPC 错误码与批量请求、平台/关键词过滤、原始价格字段透传、图片计费字段、`limit` 截断、静态 setup 信息、HTTP 500/401、非 JSON、异常 JSON 结构、API code 非 0、超时、连接失败、缓存 TTL、无 Authorization 请求头、非法超时环境变量回退。

## 发布清单

1. 许可证：MIT，见 [LICENSE](./LICENSE)。
2. 公开仓库：<https://github.com/yoyo-sincerely/chaselux-mcp>（Issues 已开启），维护者 `yoyo-sincerely`。
3. npm 发布：**待完成**。执行 `npm login` 后 `npm publish --registry https://registry.npmjs.org`；本机 npm 当前未登录，`npm config get registry` 仍可能是镜像，请显式指定官方 registry。
4. npm 发布后确认 `npx -y chaselux-mcp` 可用，再按 `SUBMISSION.md` 提交到 Smithery / mcp.so / Glama / Official MCP Registry；PulseMCP 提交页当前暂停。
5. 目录用的 logo 与维护者信息已补齐，若平台要求额外字段再按页面填写。

目录提交文案与平台清单见同目录 [SUBMISSION.md](./SUBMISSION.md)。
