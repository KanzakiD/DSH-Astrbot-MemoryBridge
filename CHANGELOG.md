# Changelog

本项目版本遵循：大版本整改 `x.0.0`、功能性更新 `1.x.0`、bug 修复等小改动 `1.1.x`。

## [1.0.0] - 2026-12-22

首个版本（大版本）。

### 新增

- AstrBot 消息监听：WebSocket 实时订阅 + 本机优先探测（`127.0.0.1:6185`）+ 云端远程。
- 记忆写入：消息 → 记忆转换，经 dsh-engram 回环 API（`POST /api/engram/import`）落库。
- 侧栏面板：入口挂载 DSH 左侧（`sidebar.panellist` 槽位），含连接状态、实时消息流、桥接统计、记忆设置、版本更新。
- 入库脱敏：清洗常见密钥与个人信息。
- 版本更新检测：默认国内镜像，可切官方 npm / GitHub Release，支持手动与自动更新。
- 配套 AstrBot 转发插件（`companion/astrbot_plugin_memory_bridge`），覆盖更全的消息事件。
- 兼容检测：连接后检测 AstrBot 记忆相关插件，当前支持 Self Learning（[NickCharlie/astrbot_plugin_self_learning](https://github.com/NickCharlie/astrbot_plugin_self_learning)）。
- 双语面板（中文 / English）与双语 README。
