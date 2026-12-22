import os
import time

import aiohttp

from astrbot.api.event import filter, AstrMessageEvent
from astrbot.api.star import Context, Star

# 兼容支持列表：AstrBot 记忆相关插件（检测目录名）。
# ⚠️ 维护约定：每新增一个兼容插件，同步更新：
#   - DSH 侧 lib/compat.js 的 COMPAT_REGISTRY；
#   - README.md「兼容支持列表」与 CHANGELOG.md。
COMPAT_REGISTRY = [
    {
        "id": "astrbot_plugin_self_learning",
        "name": "Self Learning（自主学习）",
        "repo": "https://github.com/NickCharlie/astrbot_plugin_self_learning",
        "desc": "AstrBot 群聊自主学习插件：表达风格、群黑话、社交关系、长期记忆与知识图谱",
        "keys": ["astrbot_plugin_self_learning", "self_learning"],
    },
    {
        "id": "astrbot_plugin_bilibili_ai_bot",
        "name": "B站 AI Bot（bilibili_ai_bot）",
        "repo": "https://github.com/chenluQwQ/astrbot_plugin_bilibili_ai_bot",
        "desc": "AstrBot 的 B 站 AI 角色插件：自己逛 B 站、回评论/私信、发动态，并维护看视频与聊天记忆",
        "keys": ["astrbot_plugin_bilibili_ai_bot", "bilibili_ai_bot"],
    },
    {
        "id": "astrbot_plugin_livingmemory",
        "name": "LivingMemory（长期记忆）",
        "repo": "https://github.com/lxfight-s-Astrbot-Plugins/astrbot_plugin_livingmemory",
        "desc": "AstrBot 长期记忆插件：把对话总结成带生命周期的记忆，支持语义召回、知识图谱与记忆管理面板",
        "keys": ["astrbot_plugin_livingmemory", "livingmemory"],
    },
]

COMPAT_REPORT_INTERVAL = 60  # 秒


class MemoryBridgeCompanion(Star):
    """记忆宫殿桥接器配套插件：把 AstrBot 消息实时转发到 DSH 记忆宫殿桥接器，
    并检测 AstrBot 里的记忆相关插件（如 Self Learning）上报给桥接器。"""

    def __init__(self, context: Context, config: dict = None):
        super().__init__(context)
        self.config = config or {}
        self._last_compat_report = 0

    # ── 转发消息 ──────────────────────────────────────────────
    @filter.event_message_type(filter.EventMessageType.ALL)
    async def on_message(self, event: AstrMessageEvent):
        text = event.message_str
        if text and text.strip():
            await self._forward(text, event)
        await self._maybe_report_compat()

    async def _forward(self, text: str, event: AstrMessageEvent):
        base = self._ingest_base()
        url = f"{base}/api/memorybridge/ingest"
        payload = {
            "text": text,
            "sender": self._safe(lambda: event.get_sender_name()),
            "session_id": self._safe(lambda: event.get_session_id()),
            "group_id": self._safe(lambda: event.get_group_id()),
            "platform": self._safe(lambda: event.get_platform_name()),
        }
        try:
            async with aiohttp.ClientSession() as session:
                async with session.post(url, json=payload, headers=self._headers(), timeout=aiohttp.ClientTimeout(total=5)) as resp:
                    await resp.text()
        except Exception:
            pass

    # ── 兼容检测 ──────────────────────────────────────────────
    def _plugins_dir(self):
        # 本文件位于 AstrBot 的 data/plugins/astrbot_plugin_memory_bridge/main.py
        return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    def _detect_compat(self):
        plugins_dir = self._plugins_dir()
        found = []
        try:
            entries = {n.lower() for n in os.listdir(plugins_dir)}
        except Exception:
            return found
        for item in COMPAT_REGISTRY:
            if any(k.lower() in entries for k in item.get("keys", [])):
                found.append(
                    {"id": item["id"], "name": item["name"], "repo": item.get("repo", ""), "desc": item.get("desc", "")}
                )
        return found

    async def _maybe_report_compat(self):
        now = time.time()
        if now - self._last_compat_report < COMPAT_REPORT_INTERVAL:
            return
        self._last_compat_report = now
        found = self._detect_compat()
        base = self._ingest_base()
        url = f"{base}/api/memorybridge/compat"
        try:
            async with aiohttp.ClientSession() as session:
                async with session.post(url, json={"plugins": found}, headers=self._headers(), timeout=aiohttp.ClientTimeout(total=5)) as resp:
                    await resp.text()
        except Exception:
            pass

    def _ingest_base(self):
        return str(self.config.get("ingest_url") or "http://127.0.0.1:5320").rstrip("/")

    def _headers(self):
        """跨机（桥接器 ingestHost=0.0.0.0）时携带令牌；本机回环无需令牌也会放行。"""
        token = str(self.config.get("ingest_token") or "").strip()
        return {"X-Bridge-Token": token} if token else {}

    @staticmethod
    def _safe(fn):
        try:
            value = fn()
            return value if value is not None else ""
        except Exception:
            return ""
