import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * AstrBot 记忆相关插件兼容支持列表（单一事实来源）。
 * 配套 AstrBot 转发插件连接后扫描插件目录，把命中的插件上报给本插件；
 * 桥接器按此表归一化展示，并提供「自选导入」入口。
 *
 * ⚠️ 维护约定：每新增一个兼容插件，都必须同时更新：
 *   1. 本文件的 COMPAT_REGISTRY（含 memoryOverlap / importable）；
 *   2. 配套插件 companion/astrbot_plugin_memory_bridge/main.py 里的 COMPAT_REGISTRY；
 *   3. README.md 的「兼容支持列表」章节（含「记忆重叠」说明）；
 *   4. CHANGELOG.md 的对应版本条目。
 *
 * 每个条目必须明确说明「是否有记忆重叠」：memoryOverlap 字段。
 */
export const COMPAT_REGISTRY = [
  {
    id: 'astrbot_plugin_self_learning',
    name: 'Self Learning（自主学习）',
    repo: 'https://github.com/NickCharlie/astrbot_plugin_self_learning',
    desc: 'AstrBot 群聊自主学习插件：表达风格、群黑话、社交关系、长期记忆与知识图谱',
    keys: ['astrbot_plugin_self_learning', 'self_learning'],
    importable: true,
    memoryOverlap: '有重叠可能：Self Learning 的 memories 与桥接器从 AstrBot 消息流写入的记忆同源（同一批对话）；dsh-engram 会合并近重复、把矛盾建边待裁决。建议按需选择导入，避免多来源重复灌入。',
  },
];

export class CompatTracker {
  constructor() {
    this.detected = {};
    this.lastReportAt = null;
  }

  /** 接收配套插件上报的命中列表（原始 id），按注册表归一化（合并，不覆盖已检测项）。 */
  report(rawList) {
    if (!Array.isArray(rawList)) return;
    this.lastReportAt = Date.now();
    for (const item of rawList) {
      if (!item || typeof item !== 'object' || !item.id) continue;
      const reg = COMPAT_REGISTRY.find((r) => r.id === item.id || (r.keys || []).includes(item.id));
      this.detected[item.id] = {
        id: reg ? reg.id : item.id,
        name: (reg && reg.name) || item.name || item.id,
        repo: (reg && reg.repo) || item.repo || '',
        desc: (reg && reg.desc) || item.desc || '',
        memoryOverlap: (reg && reg.memoryOverlap) || '',
        importable: Boolean(reg && reg.importable),
        detectedAt: Date.now(),
      };
    }
  }

  snapshot() {
    return Object.values(this.detected);
  }

  get registry() {
    return COMPAT_REGISTRY;
  }
}

/** 扫描 AstrBot 插件目录直接检测（桥接器侧即时检测，不依赖配套插件上报/消息触发）。 */
export function detectCompatByDir(dataDir) {
  const base = resolveAstrBotDataDir(dataDir);
  let names = [];
  try { names = readdirSync(join(base, 'plugins')).map((n) => n.toLowerCase()); } catch (_) { return []; }
  const set = new Set(names);
  const out = [];
  for (const reg of COMPAT_REGISTRY) {
    if ((reg.keys || []).some((k) => set.has(k.toLowerCase()))) {
      out.push({ id: reg.id, name: reg.name, repo: reg.repo, memoryOverlap: reg.memoryOverlap, importable: reg.importable });
    }
  }
  return out;
}

const KIND_MAP = {
  conversation: 'episode',
  manual_remember: 'fact',
  concept: 'fact',
  fact: 'fact',
  preference: 'preference',
  decision: 'decision',
  episode: 'episode',
  skill: 'skill',
};

function resolveAstrBotDataDir(dataDir) {
  if (dataDir) return dataDir;
  if (process.env.ASTRBOT_DATA_DIR) return process.env.ASTRBOT_DATA_DIR;
  return join(homedir(), '.astrbot', 'data');
}

function findSelfLearningDb(dataDir) {
  const base = resolveAstrBotDataDir(dataDir);
  const direct = join(base, 'plugin_data', 'astrbot_plugin_self_learning', 'messages.db');
  if (existsSync(direct)) return direct;
  try {
    const pd = join(base, 'plugin_data');
    for (const name of readdirSync(pd)) {
      if (!name.toLowerCase().includes('self_learning')) continue;
      const p = join(pd, name, 'messages.db');
      if (existsSync(p)) return p;
    }
  } catch (_) { /* ignore */ }
  return null;
}

/**
 * 只读读取 Self Learning 的 memories 表，映射为统一导入条目。
 * - importance: 0-10 整数 → 0-1
 * - memory_type: conversation→episode、manual_remember/concept→fact，其余兜底 episode
 * - 正文加 [SelfLearning] 前缀便于识别来源
 */
export async function readSelfLearningMemories({ dataDir } = {}) {
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = findSelfLearningDb(dataDir);
  if (!dbPath) throw new Error('未找到 Self Learning 数据库（messages.db），请确认已安装并运行 Self Learning，或配置 astrbotDataDir');
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const rows = db.prepare(
      'SELECT id, content, importance, memory_type, group_id, user_id FROM memories ORDER BY created_at ASC',
    ).all();
    const items = [];
    for (const r of rows) {
      const content = String(r.content || '').trim();
      if (content.length < 4) continue;
      const kind = KIND_MAP[String(r.memory_type || '').toLowerCase()] || 'episode';
      const imp = Math.max(0, Math.min(1, (Number(r.importance) || 5) / 10));
      items.push({ content: `[SelfLearning] ${content}`, kind, importance: imp, sourceId: r.id });
    }
    return { items, total: rows.length, dbPath };
  } finally {
    db.close();
  }
}
