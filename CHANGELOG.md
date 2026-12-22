# Changelog

本项目版本遵循：大版本整改 `x.0.0`、功能性更新 `1.x.0`、bug 修复等小改动 `1.1.x`。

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
