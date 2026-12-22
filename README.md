<div align="center">

<img src="icon-256.svg" width="160" alt="DSH-Astrbot-MemoryBridge · 记忆宫殿桥接器">

# DSH-Astrbot-MemoryBridge · 记忆宫殿桥接器

<p align="center"><b>把 AstrBot 的消息流接进 DeepSeek Harness 的记忆宫殿。</b><br>
监听 AstrBot（本机 / 云端）的实时消息，转换为记忆条目写入 <a href="https://github.com/kenz1117/dsh-engram">dsh-engram</a> 记忆宫殿，自带侧栏面板与版本更新检测。</p>

<p align="center">
  <a href="https://github.com/KanzakiD/DSH-Astrbot-MemoryBridge"><img alt="GitHub last commit" src="https://img.shields.io/github/last-commit/KanzakiD/DSH-Astrbot-MemoryBridge"></a>
  <a href="LICENSE"><img alt="GitHub license" src="https://img.shields.io/github/license/KanzakiD/DSH-Astrbot-MemoryBridge"></a>
  <a href="https://github.com/KanzakiD/DSH-Astrbot-MemoryBridge/issues"><img alt="GitHub issues" src="https://img.shields.io/github/issues/KanzakiD/DSH-Astrbot-MemoryBridge"></a>
  <a href="https://awesome-dsh-plugin.com"><img alt="Awesome DSH Plugin" src="https://awesome-dsh-plugin.com/badge.svg"></a>
</p>

中文 | [English](README.en.md)

</div>

> [!NOTE]
> 本项目是 DeepSeek Harness（DSH）与 AstrBot 的第三方社区插件，不属于 DSH 官方、AstrBot 官方或 dsh-engram 项目，也不受上述项目的赞助、认可或维护。

## 功能

- **监听 AstrBot**：配套转发插件在 AstrBot 内实时捕获消息事件并推送到桥接器（本机或云端）；启动时**优先探测本机**（`127.0.0.1:6185`），命中则默认监听本机。
- **自动配置 AstrBot 侧**：探测到本机 AstrBot 后，自动把配套转发插件投放到 AstrBot 插件目录并写好 `ingest_url`；若在面板填了 AstrBot API Key（`plugin` 权限），还会自动调用 OpenAPI 重载插件——**装上就能用，无需手动复制文件/改配置**。
- **写入记忆宫殿**：把消息转换为记忆条目，进程内调用 dsh-engram 的 `engram_save` 工具落库（免 HTTP 鉴权），支持 `user` / `project` / `shared` 三种 scope 与五种 kind。
- **跨机支持**：把 `ingestHost` 设为 `0.0.0.0` 并配置 `ingestToken`，即可让云端/局域网 AstrBot 的配套插件带令牌推送。
- **兼容检测与自动导入**：检测 AstrBot 里的记忆相关插件（当前支持 Self Learning、B站 AI Bot），**检测到即自动导入**其记忆（增量去重、可关闭），也可手动补导，见[兼容支持](#兼容支持)。
- **侧栏面板**：入口挂载在 DSH 左侧（`sidebar.panellist` 槽位），展示连接状态、配套插件状态、实时消息流、桥接统计、设置与更新。
- **版本更新检测**：默认走国内镜像（`registry.npmmirror.com`），可切换官方 npm 或 GitHub Release；支持手动更新与自动更新开关。
- **入库脱敏**：写入前清洗常见密钥、手机号、身份证号等敏感信息。
- **零外部服务**：纯本机回环写入，不引入额外数据库或云服务。

## 环境要求

| 项目 | 要求 |
| --- | --- |
| DeepSeek Harness | 建议 `0.3.0-rc.x` 及以上 |
| dsh-engram | 已安装（本插件写入其记忆宫殿） |
| AstrBot | 4.x（由本插件自动投放配套转发插件） |
| Node.js | 22+（内置 `fetch` / `node:sqlite`，无原生依赖） |

## 快速开始

### 安装桥接器（DSH 插件）

从 GitHub 源码安装（当前可用方式）：

```sh
dsh plugin add github:KanzakiD/DSH-Astrbot-MemoryBridge
```

> npm 包（`dsh-astrbot-memorybridge`）发布后，也可直接用 `dsh plugin add dsh-astrbot-memorybridge` 或在插件市场安装；收录信息见[收录](#收录)。

安装后确认插件中心出现「记忆宫殿桥接器」侧栏入口。

### AstrBot 侧：默认全自动

DSH 装上本插件后，启动时会自动完成以下动作（面板「连接」卡片可看到状态与结果）：

1. 探测本机 AstrBot（`127.0.0.1:6185`）与数据目录（默认 `~/.astrbot/data`）；
2. 把配套转发插件投放到 `<数据目录>/plugins/astrbot_plugin_memory_bridge/`，并写入 `<数据目录>/config/astrbot_plugin_memory_bridge_config.json`（`ingest_url` 自动指向 `http://127.0.0.1:5320`）；
3. 若配置了 `astrbotApiKey`（AstrBot 后台生成、含 `plugin` 权限的 `abk_` 开头的 Key），自动调用 `POST /api/v1/plugins/reload` 重载该插件；
4. 未配置 Key 时仅差一步：在 AstrBot 插件管理里点一次「重载」或重启 AstrBot。

也可以在面板点「安装 / 修复配套插件」手动触发（同步配置并尝试重载）。`autoInstallCompanion` 设为 `false` 可关闭自动投放。

**跨机 / 云端 AstrBot**：在 DSH 面板把 `ingestHost` 设为「局域网 0.0.0.0」、填一个 `ingestToken` 并保存，然后重启 DSH；在 AstrBot 侧配套插件配置里把 `ingest_url` 填成 DSH 所在机器的可达地址（如 `http://192.168.1.10:5320`）、`ingest_token` 填同一个令牌即可。

**手动安装（备用）**：在 AstrBot 的 `data/plugins` 下放入 `companion/astrbot_plugin_memory_bridge` 目录，然后在 AstrBot WebUI 重载插件。

## 配置

所有配置均可通过面板「连接 / 记忆设置 / 版本更新」三处修改，保存后即时生效并持久化到数据目录。

| 配置项 | 默认值 | 作用 |
| --- | --- | --- |
| `sourceMode` | `auto` | 监听模式：`auto` 优先本机 / `local` / `cloud` / `off` |
| `astrbotWsUrl` | 空 | 保留字段（当前版本未使用；消息由配套插件经 `ingest` 推送） |
| `astrbotToken` | 空 | AstrBot 消息事件通道令牌（可选） |
| `astrbotHttpBase` | 空 | AstrBot OpenAPI 基址，用于探测/状态（留空自动推导） |
| `autoDetectLocal` | `true` | 启动时优先探测本机 `127.0.0.1:6185` |
| `astrbotDataDir` | 空 | AstrBot 数据目录（默认 `~/.astrbot/data`），用于读取兼容插件数据库 |
| `ingestPort` | `5320` | 独立 ingest 服务端口（配套 AstrBot 插件连这里） |
| `ingestHost` | `127.0.0.1` | ingest 监听地址：`127.0.0.1` 仅本机 / `0.0.0.0` 局域网（非本机来源必须带令牌） |
| `ingestToken` | 空 | ingest 访问令牌；跨机部署时必填，并自动同步到配套插件配置 |
| `autoInstallCompanion` | `true` | 启动时自动把配套插件投放并配置到本机 AstrBot |
| `astrbotApiKey` | 空 | AstrBot OpenAPI Key（`abk_`，`plugin` 权限），用于自动重载配套插件 |
| `autoImportCompat` | `true` | 检测到可导入的兼容插件后自动导入其记忆（增量去重；设为 `false` 则仅手动导入） |
| `scope` | `user` | 记忆落库范围：`user`（私人宫殿）/ `project` / `shared` |
| `defaultKind` | `episode` | 默认类型：`fact` / `preference` / `decision` / `episode` / `skill` |
| `minConfidence` | `0.3` | 置信度下限，低于此值不落库 |
| `redact` | `true` | 入库前脱敏 |
| `maxContentLen` | `2000` | 单条记忆正文上限 |
| `engramApiBase` | 空 | dsh-engram 回环 API 基址（留空自动探测） |
| `updateChannel` | `stable` | 更新通道：`stable` / `prerelease` |
| `updateSource` | `mirror` | 更新源：`mirror` / `github` / `npm` |
| `autoUpdate` | `false` | 发现新版本时自动触发更新 |
| `checkIntervalMs` | `21600000` | 定时检测间隔（默认 6 小时） |

## 数据流

```
AstrBot（内置配套转发插件） ──POST /api/memorybridge/ingest──▶ 桥接器 ──转换·脱敏·scope 判定──▶ dsh-engram
                           （独立回环服务 127.0.0.1:5320）              （进程内 engram_save 工具）
```

- **来源适配层**（`lib/astrbot-source.js`）：本机 AstrBot 探测（优先本机、命中默认本地）+ ingest 活跃度跟踪；`POST /api/memorybridge/ingest` 是统一 ingest 入口（配套插件经独立回环服务访问，免 DSH 鉴权），也是后续接入 AstrBot 社区插件 / 其他消息源的兼容点。
- **桥接层**（`lib/bridge.js`）：消息 → 记忆内容转换、脱敏、scope / kind 判定、统计。
- **写入层**（`lib/sink.js`）：进程内调用 dsh-engram 的 `engram_save` 工具落库（免 HTTP 鉴权，工具内部已脱敏）。

## 兼容支持

### 支持列表

| 插件 | 状态 | 导入源 |
| --- | --- | --- |
| **Self Learning（自主学习）**<br>[NickCharlie/astrbot_plugin_self_learning](https://github.com/NickCharlie/astrbot_plugin_self_learning) | ✅ 检测 + 自动/手动导入 | `messages.db` 的 `memories` 表 |
| **B站 AI Bot（bilibili_ai_bot）**<br>[chenluQwQ/astrbot_plugin_bilibili_ai_bot](https://github.com/chenluQwQ/astrbot_plugin_bilibili_ai_bot) | ✅ 检测 + 自动/手动导入 | `bilibot.sqlite3` 的 `memories` 表 + `permanent_memory.json`（`memory.json` 兜底） |
| **LivingMemory（长期记忆）**<br>[lxfight-s-Astrbot-Plugins/astrbot_plugin_livingmemory](https://github.com/lxfight-s-Astrbot-Plugins/astrbot_plugin_livingmemory) | ✅ 检测 + 自动/手动导入 | `livingmemory.db` 的 `documents` 表（`text` + `metadata`） |

### 工作方式

配套 AstrBot 转发插件（或桥接器自身的目录扫描）检测到记忆相关插件后，**默认自动导入**其记忆：

- `autoImportCompat: true`：检测到即导入，按来源 ID **增量去重**（只导新增；每个插件每次会话只触发一次）
- 面板「兼容插件」卡片显示检测与导入结果；也可点「导入记忆」手动补导（已导入过的自动跳过）
- 全程**只读**读取原数据库，不改原数据

### 记忆重叠说明

**Self Learning（自主学习）**

- ⚠️ 有重叠可能：其 `memories` 与桥接器从 AstrBot 消息流写入的记忆同源（同一批对话）。
- dsh-engram 会合并近重复、把矛盾建边待裁决，建议按需选择是否导入。

**B站 AI Bot（bilibili_ai_bot）**

- ⚠️ 有重叠可能：看过的视频、聊过的天、用户画像摘要与桥接器从消息流写入的记忆同源。
- 字段映射：`chat / video / dynamic / bangumi / live` → `episode`；`user_summary / self` → `fact`；`importance` 1-10 归一到 0-1。
- 跳过项：`privacy=1`（插件标注「敏感不出域」）、已过期条目、过短文本。

**LivingMemory（长期记忆）**

- ⚠️ 有重叠可能：其 `documents`（对话总结出的长期记忆）与桥接器从 AstrBot 消息流写入的记忆同源（同一批对话）。
- 只导入 `status=active` 的文档，跳过已归档（`archived`）与被取代（`superseded_by`）的条目；原子表 `memory_atoms` 是同一批记忆的细分，不重复导入。
- 字段映射：`memory_type` → `fact / preference / decision / skill / episode`（未标注时按 `atom_types` 推断，默认 `episode`）；`importance` 本身为 0-1，直接沿用。

**记忆会重叠冲突吗？** 不会硬冲突/覆盖：dsh-engram 写入有四态 `accept`(新) / `merge`(近重复→合并强化) / `defer`(疑似矛盾→建边待你裁决) / `drop`(低熵)。同源消息可能产生「近重复」，所以导入做成**增量去重 + 可关闭**：默认检测到即导入新增条目，也可以关掉 `autoImportCompat`，改为按需点「导入记忆」手动补导。

> [!IMPORTANT]
> 维护约定：每新增一个兼容插件、或每做一次功能性新增，都必须同步更新——
> 1. `lib/compat.js` 与配套插件 `companion/astrbot_plugin_memory_bridge/main.py` 里的 `COMPAT_REGISTRY`；
> 2. **每新增兼容插件必须说明「是否有记忆重叠」**（`memoryOverlap` 字段 + 下方「记忆重叠说明」小节）；
> 3. **每个兼容插件必须支持「自动导入 + 手动补导」**（`importable` + 只读读取器返回 `sourceId` 用于增量去重 + 面板导入按钮）；
> 4. 本 README 的「支持列表」与「记忆重叠说明」；
> 5. `CHANGELOG.md` 的对应版本条目。

## 版本更新

- 检测源默认国内镜像 `registry.npmmirror.com`（国内网络更快），可在面板切换 `GitHub Release` 或官方 npm。
- 检测到新版本后面板会提示；可「手动更新」，也可开启「自动更新」。
- 更新时自动定位 DSH 自带 CLI（`resources/runtime/cli/bin/dsh`），以 `github:KanzakiD/DSH-Astrbot-MemoryBridge#v<tag>` 源码方式安装并带上当前 `--profile`，完成后重启 DSH 生效；找不到 CLI 时面板给出可复制命令。
- 若当前是本地链接安装（`link:` / `file:`）：源码已是最新则提示「无需下载，重载 DSH 即可」；落后则提示先更新本地源码（如 `git pull`）。

## 收录

本插件遵循 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 收录规范：声明 `dsh.bundle` manifest、可用 `dsh plugin add` 安装、仓库含真实代码并加 `dsh-plugin` topic。

- **收录状态**：待提交收录 PR（awesome 要求仓库创建满 1 天，本仓库创建于 2026-12-22，满期后提交）。
- **npm 包**：`dsh-astrbot-memorybridge`（待发布；发布前请用上方 GitHub 源码方式安装）。

## 安全与限制

- `ingest` 默认只监听 `127.0.0.1` 且仅接受本机回环来源；把 `ingestHost` 改为 `0.0.0.0` 后，非本机请求必须携带与 `ingestToken` 一致的 `X-Bridge-Token`（未设令牌则一律拒绝）。面板写操作端点始终只接受本机来源。
- 配套插件自动投放只写自己的插件目录与配置文件（`astrbot_plugin_memory_bridge*`），不删除、不修改 AstrBot 的其他插件或数据。
- 入库前脱敏：清洗 `sk-` 系密钥、Bearer token、GitHub token、AWS Key、PEM 私钥、中国大陆手机号与 18 位身份证号。
- AstrBot 消息属不可信输入，桥接器只做文本转换与落库，不拼 shell / SQL / URL。
- 记忆宫殿的检索质量取决于 dsh-engram 自身的摄取与巩固配置，本插件只负责「送入」。

## 开发与贡献

```text
DSH-Astrbot-MemoryBridge/
├── index.js           # 插件装配：webServer 路由注册 + 生命周期
├── client.js          # 侧栏面板（React + slots 槽位）
├── lib/
│   ├── config.js      # 配置默认值、校验与持久化
│   ├── redact.js      # 入库脱敏
│   ├── astrbot-source.js  # 本机 AstrBot 探测 + ingest 活跃度
│   ├── bridge.js      # 消息→记忆转换 + 统计 + 编排
│   ├── sink.js        # 写入 dsh-engram
│   ├── compat.js      # 兼容插件注册表 + Self Learning 记忆只读导入
│   ├── companion-install.js  # 配套插件自动投放 / 写配置 / API 重载
│   ├── updater.js     # 版本检测与更新
│   └── http-api.js    # /api/memorybridge/* 路由（含令牌校验）
├── companion/astrbot_plugin_memory_bridge/  # 配套 AstrBot 转发插件
└── cordis.patch.yml   # bundle manifest
```

- 普通缺陷与功能建议请使用 [GitHub Issues](https://github.com/KanzakiD/DSH-Astrbot-MemoryBridge/issues)。
- 涉及消息监听、回环写入的修改，需要本机 DSH + AstrBot + dsh-engram 集成验证。

## 免责声明

本项目仅提供 AstrBot 消息到 dsh-engram 记忆宫殿的技术桥接能力，不提供内容托管、批量抓取或访问控制绕过服务。使用者应遵守所在地法律法规、DSH 与 AstrBot 使用规范，并妥善保管 AstrBot 令牌与账号配置。

## 许可证

本项目采用 [MIT License](LICENSE) 发布，软件按许可证约定「按原样」提供且不附带担保。
