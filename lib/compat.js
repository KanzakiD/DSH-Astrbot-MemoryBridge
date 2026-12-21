/**
 * AstrBot 记忆相关插件兼容支持列表（单一事实来源）。
 * 配套 AstrBot 转发插件连接后扫描插件目录，把命中的插件上报给本插件；
 * 桥接器按此表归一化展示，并作为后续「记忆导入」的扩展点。
 *
 * ⚠️ 维护约定：每新增一个兼容插件，都必须同时更新：
 *   1. 本文件的 COMPAT_REGISTRY；
 *   2. 配套插件 companion/astrbot_plugin_memory_bridge/main.py 里的 COMPAT_REGISTRY；
 *   3. README.md 的「兼容支持列表」章节；
 *   4. CHANGELOG.md 的对应版本条目。
 */

export const COMPAT_REGISTRY = [
  {
    id: 'astrbot_plugin_self_learning',
    name: 'Self Learning（自主学习）',
    repo: 'https://github.com/NickCharlie/astrbot_plugin_self_learning',
    desc: 'AstrBot 群聊自主学习插件：表达风格、群黑话、社交关系、长期记忆与知识图谱',
    keys: ['astrbot_plugin_self_learning', 'self_learning'],
  },
];

export class CompatTracker {
  constructor() {
    this.detected = {};
    this.lastReportAt = null;
  }

  /** 接收配套插件上报的命中列表（原始 id），按注册表归一化。 */
  report(rawList) {
    if (!Array.isArray(rawList)) return;
    this.lastReportAt = Date.now();
    const seen = {};
    for (const item of rawList) {
      if (!item || typeof item !== 'object' || !item.id) continue;
      const reg = COMPAT_REGISTRY.find((r) => r.id === item.id || (r.keys || []).includes(item.id));
      seen[item.id] = {
        id: reg ? reg.id : item.id,
        name: (reg && reg.name) || item.name || item.id,
        repo: (reg && reg.repo) || item.repo || '',
        desc: (reg && reg.desc) || item.desc || '',
        detectedAt: Date.now(),
      };
    }
    this.detected = seen;
  }

  snapshot() {
    return Object.values(this.detected);
  }

  get registry() {
    return COMPAT_REGISTRY;
  }
}
