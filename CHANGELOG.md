# Changelog

本项目版本遵循：大版本整改 `x.0.0`、功能性更新 `1.x.0`、bug 修复等小改动 `1.1.x`。

## [1.4.1] - 2026-12-22

### 修复

- 面板「更新」按钮点击无效（报「未找到 dsh 命令」）：
  - `dsh` 不在 PATH 时自动定位 DSH 桌面应用自带 CLI（`<安装目录>/resources/runtime/cli/bin/dsh.cmd`，也覆盖 runtime node 与 Windows 常见安装目录），并处理 Windows 下 `.cmd` 需经 shell 执行的问题（Node 22 直接 `execFile` 会 `EINVAL`）。
  - 更新命令改为 `github:KanzakiD/DSH-Astrbot-MemoryBridge#v<tag>` 源码方式（npm 包未发布时也能更新），并自动带上当前 `--profile`。
  - 识别本地链接安装（`link:` / `file:`）：源码已是最新时提示「无需下载，重载 DSH 即可生效」；落后时提示先更新本地源码或给出可复制命令。
  - 失败提示直接包含可复制的手动命令。

## [1.4.0] - 2026-12-22

功能性更新。

### 新增

- **兼容 LivingMemory（`astrbot_plugin_livingmemory`）**：检测 + 自动/手动导入。只读读取 `livingmemory.db` 的 `documents` 表（`text` + `metadata` JSON）；只取 `status=active`，跳过 `archived` 与被取代（`superseded_by`）条目；原子表 `memory_atoms` 不重复导入。映射：`memory_type` → `fact / preference / decision / skill / episode`（未标注时按 `atom_types` 推断），`importance` 本身 0-1 直接沿用，正文加 `[LivingMemory] ` 前缀。
- 配套转发插件 `COMPAT_REGISTRY` 同步新增 LivingMemory（配套版本 1.3.0）。

### 文档

- README / README.en：支持列表与记忆重叠说明新增 LivingMemory。

## [1.3.2] - 2026-12-22

### 修复

- README 兼容支持章节调整顺序：**支持列表置顶**，其后依次为「工作方式」与「记忆重叠说明」。中英文 README 同步。

## [1.3.1] - 2026-12-22

### 修复

- README 兼容支持章节排版：原先 5 列宽表（插件 / 仓库 / 状态 / 导入源 / 记忆重叠说明）挤在一起难以阅读，拆分为「支持列表」3 列简表 + 按插件分段的「记忆重叠说明」小节。
- 补齐 B站 AI Bot 的跳过项（已过期、过短文本），并将「自选导入」旧表述更新为「增量去重 + 可关闭 / 手动补导」。中英文 README 同步。

## [1.3.0] - 2026-12-22

功能性更新。

### 新增

- **兼容 B站 AI Bot（`astrbot_plugin_bilibili_ai_bot`）**：检测 + 记忆导入。只读读取 `bilibot.sqlite3` 的 `memories` 表与 `permanent_memory.json`（无 sqlite 时回退 `memory.json`）；跳过 `privacy=1`（敏感不出域）与已过期条目；映射 `chat/video/dynamic/bangumi/live → episode`、`user_summary/self → fact`，`importance` 1-10 归一为 0-1。
- **检测到兼容插件后自动导入**（`autoImportCompat`，默认开启）：桥接器检测到可导入的兼容插件即自动导入其记忆；按来源 ID 增量去重（状态存 `compat-imported.json`），只导新增、不重复灌入；每个插件每次会话只触发一次。面板「兼容插件」卡片新增开关，可随时关闭改为纯手动。
- **手动补导保持增量**：点「导入记忆」同样跳过已导入项；导入结果显示跳过条数与「自动导入」标记。

### 文档

- README / README.en：兼容支持列表新增 B站 AI Bot 行（导入源 + 记忆重叠说明）；维护约定更新为「自动导入 + 手动补导」；配置表新增 `autoImportCompat`。
- 配套转发插件 `COMPAT_REGISTRY` 同步新增 B站 AI Bot（配套版本 1.2.0）。

## [1.2.0] - 2026-12-22

功能性更新。

### 新增

- **配套插件自动投放**：DSH 启动后自动探测本机 AstrBot 数据目录，把 `companion/astrbot_plugin_memory_bridge` 复制进 `<数据目录>/plugins/` 并写好 `<数据目录>/config/astrbot_plugin_memory_bridge_config.json`（`ingest_url` 自动指向桥接器）；关闭自动投放可用 `autoInstallCompanion: false`。
- **自动重载配套插件**：配置 `astrbotApiKey`（AstrBot `abk_` API Key，需 `plugin` 权限）后，投放完成会调用 `POST /api/v1/plugins/reload` 自动重载；未配置时提示在 AstrBot 插件管理里点一次重载。
- **跨机 / 云端 AstrBot 支持**：新增 `ingestHost`（`127.0.0.1` / `0.0.0.0`）与 `ingestToken`；非本机来源必须携带 `X-Bridge-Token`（常量时间比较），未设置令牌一律拒绝；`action` 写操作端点始终只接受本机来源。
- **面板「配套 AstrBot 插件」区块**：显示安装 / 更新 / 配置状态、自动投放开关、「安装 · 修复配套插件」按钮，以及 `ingestHost` / `ingestToken` / `astrbotApiKey` 配置项。
- 配套转发插件新增 `ingest_token` 配置并在推送时附带 `X-Bridge-Token` 头（版本 1.1.0）。

### 改进

- 面板回传的密钥打码占位符（`********`）不再覆盖已保存的真实令牌。
- 中英文 README 同步新的 AstrBot 侧自动配置流程与配置表。

## [1.1.1] - 2026-12-22

### 修复

- 重载 DSH 后「兼容插件」检测为空：桥接器现在直接扫描 AstrBot 插件目录（`astrbotDataDir/plugins`）即时检测，不再依赖配套插件上报/消息触发；`CompatTracker.report` 改为合并模式（不覆盖已检测项）。

## [1.1.0] - 2026-12-22

功能性更新（待确认发版）。

### 新增

- **兼容插件记忆自选导入**：只读读取 Self Learning 的 `memories` 表（`importance` 0-10 归一、`memory_type` 映射 `kind`），面板按插件自选导入；每个兼容插件标注「记忆重叠说明」。
- 新增配置项 `astrbotDataDir`（AstrBot 数据目录，默认 `~/.astrbot/data`）。

## [1.0.0] - 2026-12-22

首个版本（大版本）。

### 新增

- AstrBot 消息监听：配套转发插件实时推送 + 本机优先探测（`127.0.0.1:6185`）。
- 记忆写入：消息 → 记忆转换，进程内调用 dsh-engram 的 `engram_save` 工具落库（免 HTTP 鉴权，内置脱敏）。
- 侧栏面板：入口挂载 DSH 左侧（`sidebar.panellist` 槽位），含连接状态、实时消息流、桥接统计、记忆设置、版本更新。
- 入库脱敏：清洗常见密钥与个人信息。
- 版本更新检测：默认国内镜像，可切官方 npm / GitHub Release，支持手动与自动更新。
- 配套 AstrBot 转发插件（`companion/astrbot_plugin_memory_bridge`），覆盖更全的消息事件。
- 兼容检测：连接后检测 AstrBot 记忆相关插件，当前支持 Self Learning（[NickCharlie/astrbot_plugin_self_learning](https://github.com/NickCharlie/astrbot_plugin_self_learning)）。
- 双语面板（中文 / English）与双语 README。
