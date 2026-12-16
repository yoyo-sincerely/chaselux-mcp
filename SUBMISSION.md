# ChaseLux MCP（`chaselux-mcp`）目录提交物料

> 状态（2026-12-16）：**MIT 许可证、公开 GitHub 仓库与 logo 已补齐；npm 尚未发布，未向任何目录提交**。
> 本机 `npm whoami` 仍返回 `ENEEDAUTH`（未登录）；包名 `chaselux-mcp` 在 npm registry 查询为 404（可用）。
> npm 发布与目录提交仍涉及主人账号，需要主人登录/授权后执行。

## 0. 发布前阻塞项（按顺序）

| # | 事项 | 谁来做 | 当前状态 |
|---|---|---|---|
| 1 | 确认开源许可证并添加 `LICENSE` | 主人 | ✅ MIT（2026-12-16） |
| 2 | 创建公开 GitHub 仓库并推送本目录；补 `repository` 字段 | 主人 | ✅ <https://github.com/yoyo-sincerely/chaselux-mcp> |
| 3 | `npm login` 后 `npm publish`，确认 `npm view chaselux-mcp` 可查 | 主人 | **npm 未登录，未发布**；仅 `npm pack` |
| 4 | 发布后补 `npx -y chaselux-mcp` 安装验证与包页面链接 | 主人/执行者 | 待办 |
| 5 | 准备 logo（建议 512×512 PNG）、维护者名称/联系方式 | 主人 | ✅ `assets/chaselux-icon-512.png`、维护者 `yoyo-sincerely` |
| 6 | 按平台逐个用主人账号提交 | 主人 | 待办（见 §3） |

> 可选但推荐：PulseMCP 在自己的提交页建议先把 server 发布到 [Official MCP Registry](https://github.com/modelcontextprotocol/registry/tree/main/docs)。该 registry 需要 npm 包 + 公开仓库，并在 `package.json` 增加与 GitHub 命名空间匹配的 `mcpName` 字段，同样待主人操作。

## 1. 通用字段（所有平台通用，可直接粘贴）

| 字段 | 内容 |
|---|---|
| Server 名称（英文） | `ChaseLux MCP` |
| Server 名称（中文） | `追光API MCP` |
| npm 包名 | `chaselux-mcp` |
| 仓库 | `https://github.com/yoyo-sincerely/chaselux-mcp` |
| 主页 | `https://chaselux.com` |
| 文档 | `https://chaselux.com/docs/beginner-guide` |
| 价格页 | `https://chaselux.com/model-plaza` |
| 公开数据源 | `https://chaselux.com/api/v1/model-plaza` |
| 安装命令（npm 发布后） | `npx -y chaselux-mcp` |
| 传输方式 | stdio（本地进程） |
| 运行环境 | Node.js >= 18.17，零依赖 |
| 鉴权 | 不需要 API Key；只读公开数据 |
| License | MIT |
| 维护者 | yoyo-sincerely |
| 分类 | Developer Tools / AI & Machine Learning / API Tools |
| 标签 | `mcp`、`model-context-protocol`、`chaselux`、`追光api`、`llm`、`pricing`、`model-catalog`、`claude-code`、`codex`、`gemini-cli`、`read-only` |

### 一句话标语

**EN：** Public ChaseLux models and live pricing, plus Claude Code/Codex/Gemini setup inside your MCP client.

**ZH：** 在 MCP 客户端里查询追光API 公开模型与实时价格，并获取 Claude Code / Codex / Gemini 最小接入配置。

### 短描述（粘贴用）

**EN：**

> Read-only MCP server for ChaseLux (追光API): list public models, look up live public pricing, and get Claude Code, Codex and Gemini setup info. No API key required.

**ZH：**

> 追光API 只读 MCP：查询公开模型与实时公开价格，获取 Claude Code / Codex / Gemini 最小接入配置；无需 API Key，不访问账户。

### 长描述（粘贴用）

**EN：**

> ChaseLux MCP brings the public ChaseLux (追光API) model plaza into Claude Code, Codex and any MCP-capable client. Three read-only tools: `list_models` returns the current public model index with group names, rate multipliers and optional platform/keyword filters; `get_model_price` returns the raw, unmodified `pricing` and `official_pricing` fields for a model across every public group; `get_setup_info` returns base URLs, documentation links and minimal setup snippets for Claude Code, Codex, Gemini CLI and OpenAI-compatible clients. Pricing is fetched live from <https://chaselux.com/api/v1/model-plaza> with a short in-memory cache, a configurable timeout and clear error messages. The server needs no API key and does not read accounts, balances, usage, local files or secrets. It performs no write operations, has no telemetry and does not guess private endpoints; balance/usage lookup is intentionally not implemented.

**ZH：**

> ChaseLux MCP 把追光API 的公开模型广场带进 Claude Code、Codex 等支持 MCP 的客户端。三个只读工具：`list_models` 返回当前公开模型索引、分组名称与倍率，并可按平台/关键词过滤；`get_model_price` 返回模型在每个公开分组下的原始 `pricing` / `official_pricing` 字段；`get_setup_info` 返回 Base URL、文档链接与 Claude Code / Codex / Gemini CLI / OpenAI 兼容客户端的最小配置片段。价格实时取自 <https://chaselux.com/api/v1/model-plaza>，带短时内存缓存、可配置超时与清晰错误提示。不需要 API Key，不读取账户、余额、用量、本地文件或密钥；无写操作、无遥测，更不会猜测私有接口——余额/用量查询明确未实现。

### 功能要点（列表字段可用）

- 3 个只读工具：`list_models`、`get_model_price`、`get_setup_info`
- 实时公开数据，短时缓存（默认 30s），超时可配（默认 10s）
- 原始价格字段逐字段透传，不换算单位、不改写；`billing_mode` 支持 token/image/per_request
- 清晰错误：网络失败、HTTP 4xx/5xx、非 JSON、结构异常、超时、参数错误
- 无 API Key、无账户访问、无写操作、无文件写入、无外部命令、无遥测

### 工具清单（目录页需要时填写）

| 名称 | 描述 | 只读 |
|---|---|---|
| `list_models` | Public model index with groups, rate multipliers and platform/keyword filters | 是 |
| `get_model_price` | Raw public pricing fields for a model across all public groups | 是 |
| `get_setup_info` | Base URLs, links and minimal Claude Code / Codex / Gemini CLI setup | 是 |

### 安装与配置（目录页粘贴）

```json
{
  "mcpServers": {
    "chaselux": {
      "command": "npx",
      "args": ["-y", "chaselux-mcp"]
    }
  }
}
```

Claude Code：

```bash
claude mcp add chaselux -- npx -y chaselux-mcp
```

Codex（`~/.codex/config.toml`）：

```toml
[mcp_servers.chaselux]
command = "npx"
args = ["-y", "chaselux-mcp"]
```

环境变量全部可选：`CHASELUX_BASE_URL`（默认 `https://chaselux.com`）、`CHASELUX_TIMEOUT_MS`（默认 10000，范围 100–60000）、`CHASELUX_CACHE_TTL_MS`（默认 30000，范围 0–3600000）。配置里**不要填 API Key**。

## 2. 口径与合规

- **价格**：只写“价格来自公开 model-plaza 实时数据，可能变化，以官网/控制台账单为准”。不要在任何目录文案里写死最低倍率、具体折扣或“全网最低”。
- **模型**：如举模型例子，只用已核实名称（Claude Opus 5、Claude Sonnet 5.5、GPT-6.3 Astra、Gemini 4 Neon 等）；不要宣称视频/语音模型。
- **余额/用量**：明确写“未实现”，不要暗示支持。
- **赠金**：本轮 MCP 工具与提交文案**未提赠金**。若目录页或后续回复需要注册引导，只允许使用：
  - 中文：`通过专属 promo code 注册送 ¥10 赠金，首充后解锁`
  - 英文：`Get ¥10 bonus credit with a dedicated promo code, unlocked after first top-up.`
  - 不要写“注册即送 ¥10”“免费试用”“no minimum spend”；不要自行编造 promo code。
  - 如放注册链接，格式只认 `https://chaselux.com/register?promo=<code>`（不是 `promo_code`）。
- **不要**把源码仓库里的内部变量名（如 `SUB2API_API_KEY`）当作品牌名对外；面向用户的 Codex 配置用 `CHASELUX_API_KEY` 或直接用控制台生成的配置。

## 3. 平台逐项清单

> 入口与规则核对时间：2026-12-15。平台流程会变化，提交前以对应页面为准。Smithery 文档页抓取超时，建议直接看 <https://smithery.ai/docs/build/publish>。
> 所有平台都需要**主人账号**登录，本 MVP 未创建任何账号、未提交任何内容。

### 3.1 Smithery

- 入口/文档：<https://smithery.ai>，发布说明 <https://smithery.ai/docs/build/publish>
- 前置：公开 GitHub 仓库；通常需要 GitHub 账号授权；npm 发布后更稳妥（避免引用不存在的包）。
- 账号：主人 GitHub 账号（任务计划记录为 `yoyo-sincerely`，以实际授权为准）
- 状态：**未提交（阻塞：公开仓库 + npm 发布 + GitHub 授权）**
- 提交时填写：
  - Server 名称：`chaselux` / 展示名 `ChaseLux MCP`
  - 描述：用 §1 长描述（EN），短描述可截取
  - 仓库：公开 GitHub URL；主页：`https://chaselux.com`
  - 安装/运行：stdio，`npx -y chaselux-mcp`（本地仓库阶段用 `node src/server.js`）
  - 无需配置项/密钥；如平台要求 config schema，留空并提供 `CHASELUX_BASE_URL` 等可选 env 说明
  - 标签：§1 列表
  - License：MIT
- 注意：不要提交尚未发布的 npm 包作为可安装命令；不要承诺余额/用量；不要写死价格。

### 3.2 mcp.so

- 入口：<https://mcp.so/submit>（页面说明：进入 repository 或 server URL 后自动抓取信息，核对名称、描述、配置和工具后提交，经审核上线）
- 前置：公开 GitHub 仓库或可访问的 server/npm URL；审核。
- 账号：主人账号（或按页面要求）
- 状态：**未提交（阻塞：公开仓库 + npm 发布）**
- 提交时填写：
  - Repository/Server URL：公开 GitHub 仓库链接或 npm 包链接（`https://www.npmjs.com/package/chaselux-mcp`，发布后有效）
  - 名称：`ChaseLux MCP`
  - 描述：短描述（EN/ZH 均可）；如支持中文可同时用 ZH
  - 配置：`mcpServers` JSON（§1）；无需 env/密钥
  - 工具：§1 工具清单
  - 分类/标签：§1
  - 图标：主人提供（未提供时可先不传）
  - License / 维护者：MIT / yoyo-sincerely
- 注意：等待审核期间不要重复提交；审核反馈如有，按反馈修改 README。

### 3.3 Glama

- 入口：<https://glama.ai/mcp/servers>；FAQ：<https://glama.ai/mcp/faq>
- 前置：公开 GitHub 仓库（Glama 会自动索引 GitHub/npm 上的 MCP server）；认领需 GitHub 账号。个人仓库登录 GitHub 即可认领；组织仓库需要仓库根目录 `glama.json`（schema `https://glama.ai/mcp/schemas/server.json`，`maintainers` 填 GitHub 用户名）。
- 账号：主人 GitHub 账号
- 状态：**未提交（阻塞：公开仓库 + npm 发布；之后等待自动索引或手动认领）**
- 准备动作：
  1. 发布后搜索 `chaselux-mcp` 是否已被 Glama 自动索引；
  2. 若已存在，用仓库所有者的 GitHub 账号认领并核对工具/描述；
  3. 若仓库属于组织，在仓库根目录添加（账号按实际改）：
     ```json
     {
       "$schema": "https://glama.ai/mcp/schemas/server.json",
       "maintainers": ["yoyo-sincerely"]
     }
     ```
  4. 描述用 §1 长描述（可略去实现细节，保留数据来源、只读、无密钥、三个工具）。
- 注意：Glama 会显示自动检测/质量项；不要为了分数虚构覆盖范围或能力。README 已说明未实现余额/用量。

### 3.4 PulseMCP

- 入口：<https://www.pulsemcp.com/submit>（页面也提供 server/client 提交表单）
- **当前状态（2026-12-15 实际打开页面）：提交与既有条目的修改均暂停**（页面“Last updated: September 3, 2026”）。页面建议先把 server 发布到 [Official MCP Registry](https://github.com/modelcontextprotocol/registry/tree/main/docs)，PulseMCP 恢复后会自动收录。
- 前置（恢复后）：公开仓库/npm 包、可核实描述；审核后收录。
- 账号：主人账号
- 状态：**未提交（平台暂停 + 自身发布未完成）**；文案已备好，平台恢复后粘贴。
- 提交时填写（恢复后）：
  - 名称：`ChaseLux MCP`
  - 短描述：§1 短描述（EN）
  - 长描述：§1 长描述（EN）
  - 仓库/主页/npm 链接：发布后补
  - 分类：Developer Tools、AI & Machine Learning
  - 标签：§1
  - 维护者/许可：yoyo-sincerely / MIT
- 替代动作（推荐，不依赖 PulseMCP 恢复）：主人完成 npm 发布与公开仓库后，补充 `mcpName` 并通过 Official MCP Registry 的 `mcp-publisher` 发布（字段与命名空间按该仓库文档），PulseMCP 表示恢复后会自动抓取。

## 4. 安装说明（两种阶段）

### 4.1 当前（未发布 npm / 未建公开仓库）

在拿到的 `marketing/tools/chaselux-mcp/` 目录内（随本仓库交付，或让主人拷出）运行：

```bash
node --version          # 需要 >= 18.17
npm test                # 9 个离线测试
npm run test:live       # 可选：真实访问 chaselux.com
node src/server.js      # stdio MCP server
```

Claude Code 指向本地文件：

```bash
claude mcp add chaselux -- node /absolute/path/to/chaselux-mcp/src/server.js
```

Codex 本地配置：

```toml
[mcp_servers.chaselux]
command = "node"
args = ["/absolute/path/to/chaselux-mcp/src/server.js"]
```

### 4.2 npm 发布之后（主人在确认许可证/仓库后执行）

在包目录内：

```bash
npm login --registry https://registry.npmjs.org   # 主人账号，含 2FA；本机默认 registry 是 npmmirror 镜像
npm pack --dry-run        # 核对包内容：src/、README.md
npm publish --access public --registry https://registry.npmjs.org
npm view chaselux-mcp version --registry https://registry.npmjs.org
npx -y chaselux-mcp       # 应启动并等待 stdin JSON-RPC
```

然后按 §3 各平台提交。

## 5. 提交后验证（每个平台都做）

- 列表页能打开，名称、描述、仓库/npm 链接正确。
- 安装命令在干净临时目录可用：`npx -y chaselux-mcp`，并用 `initialize` / `tools/list` / `tools/call` 冒烟（见本目录 `test/live.mjs`）。
- 页面没有写死价格/最低倍率，没有“余额/用量”误导，没有未批准的赠金表述。
- 若目录生成配置模板，确保不含任何密钥，默认 env 为空。
- 记录提交 URL、提交日期、审核状态到主人可见的渠道清单。

## 6. 参考与核对来源

- 公开数据：`https://chaselux.com/api/v1/model-plaza` 实时响应（2026-12-15；结构、字段、计费模式均在测试/手工核对中确认）。
- 接入配置来源：仓库 `frontend/src/content/beginnerGuide/zh.ts`、`frontend/src/components/keys/UseKeyModal.vue`（截至 2026-12-15）。
- 目录入口/规则：mcp.so 提交页说明、Glama FAQ/llms.txt、PulseMCP 提交页（2026-12-15 抓取）；Smithery 发布文档页（链接已记录，抓取超时，流程以页面为准）。
- 价格单位与倍率展示：`frontend/src/components/modelPlaza/ModelMarketGrid.vue`、`frontend/src/utils/pricing.ts`（README 已说明歧义与“以控制台账单为准”）。
