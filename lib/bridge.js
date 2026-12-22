import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, saveConfig, sanitize, dataDir, ensureDataDir } from './config.js';
import { redactText } from './redact.js';
import { EngramSink } from './sink.js';
import { AstrBotSource } from './astrbot-source.js';
import { Updater, PACKAGE_NAME, REPO, cmpSemver } from './updater.js';
import { CompatTracker, readSelfLearningMemories, readBilibiliBotMemories, readLivingMemoryMemories, detectCompatByDir } from './compat.js';
import { companionStatus, installCompanion as installCompanionFiles, reloadAstrBotCompanion } from './companion-install.js';

const MAX_RECENT = 50;
const SECRET_KEYS = ['astrbotToken', 'ingestToken', 'astrbotApiKey'];

/** 允许面板修改的配置键白名单。 */
const SETTABLE = [
  'sourceMode', 'astrbotWsUrl', 'astrbotToken', 'astrbotHttpBase', 'autoDetectLocal', 'astrbotDataDir',
  'ingestPort', 'ingestHost', 'ingestToken', 'autoInstallCompanion', 'astrbotApiKey', 'autoImportCompat',
  'scope', 'defaultKind', 'minConfidence', 'redact', 'maxContentLen', 'engramApiBase',
  'updateChannel', 'updateSource', 'autoUpdate', 'checkIntervalMs',
];

// ── 兼容插件导入状态（记录已导入的 sourceId，自动导入据此做增量去重）──
function importStatePath() {
  return join(dataDir(), 'compat-imported.json');
}
function loadImportSeen() {
  try {
    const p = importStatePath();
    if (existsSync(p)) {
      const obj = JSON.parse(readFileSync(p, 'utf8'));
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
    }
  } catch (_) {}
  return {};
}
function saveImportSeen(obj) {
  try {
    ensureDataDir();
    writeFileSync(importStatePath(), JSON.stringify(obj), 'utf8');
  } catch (_) {}
}

export class MemoryBridge {
  constructor({ ctx, config, log, version }) {
    this.ctx = ctx;
    this.log = log || (() => {});
    this.version = version || '';
    this.config = loadConfig(config);
    this.recent = [];
    this.stats = { received: 0, written: 0, failed: 0, lastAt: null };
    this.hostHint = null;
    this.updateTimer = null;
    this.sink = new EngramSink({ ctx, config: this.config, log: this.log });
    this.updater = new Updater({ config: this.config, log: this.log, currentVersion: this.version });
    this.source = new AstrBotSource({ config: this.config, log: this.log });
    this.compat = new CompatTracker();
    this.compatImports = {};
    this.companionState = { at: null, installed: false, message: '', reload: null };
  }

  setHostHint(host) {
    if (host) this.hostHint = String(host);
  }

  async start() {
    await this.source.start();
    try {
      const fromDir = detectCompatByDir(this.config.astrbotDataDir);
      if (fromDir.length) { this.compat.report(fromDir); this._maybeAutoImport(fromDir); }
    } catch (_) {}
    this._autoProvisionCompanion().catch((e) => this.log(`[memorybridge] 自动投放配套插件失败：${e?.message || e}`));
    const interval = this.config.checkIntervalMs;
    this.updateTimer = setInterval(() => { this.checkUpdate().catch(() => {}); }, interval);
    setTimeout(() => { this.checkUpdate().catch(() => {}); }, 8000);
  }

  /** 启动时自动：本机 AstrBot 目录存在且配套插件缺失/过期 → 自动投放 + 写配置 + 尝试重载。 */
  async _autoProvisionCompanion() {
    const cfg = this.config;
    if (!cfg.autoInstallCompanion) return { ok: false, skipped: true };
    const st = companionStatus(cfg);
    if (!st.astrbotDirExists) return { ok: false, skipped: true };
    if (st.installed && st.upToDate && st.configured && !(cfg.ingestToken && !st.tokenConfigured)) {
      this.log(`[memorybridge] 配套插件已是最新并已配置（${st.targetDir}）`);
      return { ok: true, skipped: true };
    }
    const result = await this.installCompanion({ sync: false, reload: true, auto: true });
    this.log(`[memorybridge] 自动投放配套插件：${result.message}`);
    return result;
  }

  /** 手动/自动安装并配置配套 AstrBot 插件；reload=true 时尝试调用 AstrBot API 重载。 */
  async installCompanion({ sync = true, reload = true, auto = false } = {}) {
    const install = installCompanionFiles(this.config, { sync });
    let reloadRes = null;
    if (install.ok && reload) {
      reloadRes = await reloadAstrBotCompanion(this.config).catch((e) => ({ ok: false, message: String(e?.message || e) }));
    }
    let message;
    if (!install.ok) {
      message = install.error || '配套插件投放失败';
      this.companionState = { at: Date.now(), installed: false, auto, message, reload: reloadRes };
      return { ok: false, error: message, message, install, reload: reloadRes };
    }
    const parts = [];
    parts.push(install.changed ? `已投放配套插件到 AstrBot（更新 ${install.copied.length} 个文件）` : '配套插件已是最新');
    if (install.ingestUrl) parts.push(`ingest_url=${install.ingestUrl}`);
    if (reloadRes) {
      parts.push(reloadRes.ok ? '并已自动重载插件' : reloadRes.message);
    }
    message = parts.join('；');
    this.companionState = { at: Date.now(), installed: true, auto, message, reload: reloadRes };
    return { ok: true, message, install, reload: reloadRes };
  }

  /** 仅调用 AstrBot API 重载配套插件（不重新投放文件）。 */
  async reloadCompanion() {
    const reload = await reloadAstrBotCompanion(this.config);
    this.companionState = { ...this.companionState, at: Date.now(), reload };
    return reload;
  }

  _toMemoryContent(message) {
    let text = String(message.text || '').trim();
    if (!text) return '';
    if (this.config.redact) text = redactText(text);
    if (text.length > this.config.maxContentLen) text = text.slice(0, this.config.maxContentLen);
    const sender = message.sender ? message.sender : 'unknown';
    const platform = message.platform ? `/${message.platform}` : '';
    return `[AstrBot${platform}] ${sender}: ${text}`;
  }

  /** 核心：把一条 AstrBot 消息写入记忆宫殿。 */
  async ingest(message) {
    this.source.markIngest();
    this.stats.received += 1;
    this.stats.lastAt = Date.now();
    const entry = {
      text: message.text,
      sender: message.sender || '',
      sessionId: message.sessionId || '',
      platform: message.platform || 'astrbot',
      groupId: message.groupId || '',
      at: Date.now(),
    };
    this.recent.unshift(entry);
    if (this.recent.length > MAX_RECENT) this.recent.length = MAX_RECENT;

    const content = this._toMemoryContent(message);
    if (!content) return { ok: false, skipped: true, reason: 'empty' };
    const record = {
      content,
      scope: this.config.scope,
      kind: this.config.defaultKind,
      confidence: 0.5,
      importance: 0.4,
      sessionId: message.sessionId || `${message.platform || 'astrbot'}:${message.groupId || message.sender || 'unknown'}`,
      createdAt: message.timestamp || Date.now(),
    };
    try {
      const result = await this.sink.write([record]);
      this.stats.written += 1;
      return { ok: true, imported: typeof result?.count === 'number' ? result.count : 1 };
    } catch (e) {
      this.stats.failed += 1;
      return { ok: false, error: String(e?.message || e) };
    }
  }

  checkUpdate() {
    return this.updater.check();
  }

  /** 探测 DSH profile 目录及本插件在该 profile 中的安装方式（link:/file: 本地链接 vs 包管理安装）。 */
  detectProfile() {
    try {
      const root = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'profiles');
      if (!existsSync(root)) return null;
      for (const name of readdirSync(root)) {
        const pkgPath = join(root, name, 'package.json');
        if (!existsSync(pkgPath)) continue;
        try {
          const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
          const spec = (pkg.dependencies && pkg.dependencies[PACKAGE_NAME]) || (pkg.devDependencies && pkg.devDependencies[PACKAGE_NAME]);
          if (!spec) continue;
          const specStr = String(spec);
          const m = /^(?:link|file):(.+)$/.exec(specStr);
          return { profile: name, spec: specStr, linkPath: m ? m[1] : '' };
        } catch (_) { /* 读下一个 profile */ }
      }
    } catch (_) { /* ignore */ }
    return null;
  }

  async applyUpdate() {
    const info = this.updater.snapshot();
    if (!info.available) return { ok: false, error: '当前已是最新版本' };
    const tag = info.latestTag || `v${info.latestVersion}`;
    const spec = `github:${REPO}#${tag}`; // 走 GitHub 源码 + tag（npm 包未发布时也可更新）
    const command = `dsh plugin add ${spec}`;
    const prof = this.detectProfile();

    // 本地链接安装（link:/file:）：代码就在本地目录，不需下载，重载 DSH 即可
    if (prof && prof.linkPath) {
      let localVer = '';
      try { localVer = JSON.parse(readFileSync(join(prof.linkPath, 'package.json'), 'utf8')).version || ''; } catch (_) {}
      const fresh = localVer && cmpSemver(localVer, info.latestVersion) >= 0;
      if (fresh) {
        return { ok: true, localLink: true, command, message: `当前为本地链接安装（${prof.spec}），本地源码已是 v${localVer}（≥ 最新 v${info.latestVersion}）：无需下载，重载 DSH 即可生效` };
      }
      return {
        ok: false, manual: true, localLink: true, command,
        error: `当前为本地链接安装（${prof.spec}），本地源码${localVer ? ` v${localVer}` : ''}低于最新 v${info.latestVersion}：请先更新本地源码（如 git pull），再重载 DSH；或改用 ${command}`,
      };
    }

    const dsh = await this.updater.findDsh();
    if (!dsh) {
      return { ok: false, manual: true, command, error: `未找到 dsh 命令，请手动执行：${command}` };
    }
    const args = ['plugin'];
    if (prof && prof.profile) args.push('--profile', prof.profile);
    args.push('add', spec);
    try {
      await this.updater.runDsh(dsh, args);
      return { ok: true, message: `已触发更新到 ${tag}（${spec}），重启 DSH 后生效` };
    } catch (e) {
      return { ok: false, manual: true, command, error: `自动更新失败：${String(e?.message || e).slice(0, 200)}；可手动执行：${command}` };
    }
  }

  /** 接收配套插件上报的兼容插件命中列表。 */
  reportCompat(rawList) {
    this.compat.report(rawList);
    try { this._maybeAutoImport(this.compat.snapshot()); } catch (_) {}
    return this.compat.snapshot();
  }

  /** 清空面板「最近消息」（仅内存列表，不影响记忆宫殿已落库数据）。 */
  clearRecent() {
    this.recent = [];
    return this.recent;
  }

  /**
   * 兼容插件导入：只读读取其数据库 → 转统一记忆 → engram_save。
   * onlyNew=true 时按 sourceId 只导入尚未导入过的条目（自动导入用，避免重复灌入）。
   */
  async importCompat(pluginId, { onlyNew = false, auto = false } = {}) {
    const reg = this.compat.registry.find((r) => r.id === pluginId);
    if (!reg) throw new Error(`未知兼容插件：${pluginId}`);
    if (!reg.importable) throw new Error(`${reg.name} 暂不支持记忆导入`);
    let read;
    if (pluginId === 'astrbot_plugin_self_learning') {
      read = await readSelfLearningMemories({ dataDir: this.config.astrbotDataDir });
    } else if (pluginId === 'astrbot_plugin_bilibili_ai_bot') {
      read = await readBilibiliBotMemories({ dataDir: this.config.astrbotDataDir });
    } else if (pluginId === 'astrbot_plugin_livingmemory') {
      read = await readLivingMemoryMemories({ dataDir: this.config.astrbotDataDir });
    } else {
      throw new Error(`暂不支持导入 ${reg.name} 的记忆`);
    }
    const all = read.items || [];
    const total = read.total ?? all.length;
    const state = loadImportSeen();
    const seen = new Set(Array.isArray(state[pluginId]) ? state[pluginId] : []);
    const items = onlyNew ? all.filter((it) => it.sourceId == null || !seen.has(String(it.sourceId))) : all;
    const skipped = all.length - items.length;
    if (!items.length) {
      const message = skipped > 0 ? `没有新增记忆（${skipped} 条已导入过）` : '没有可导入的记忆（该插件尚未学出记忆）';
      this.compatImports[pluginId] = { at: Date.now(), imported: 0, failed: 0, total, auto, message };
      return { ok: true, imported: 0, failed: 0, total, skipped, auto, message };
    }
    let imported = 0;
    let failed = 0;
    for (let i = 0; i < items.length; i += 10) {
      const batch = items.slice(i, i + 10);
      const records = batch.map((it) => ({ content: it.content, kind: it.kind, importance: it.importance }));
      try {
        const res = await this.sink.write(records, { scope: 'user', exec: { agent: { id: `compat:${pluginId}` } } });
        imported += typeof res?.count === 'number' ? res.count : records.length;
        for (const it of batch) if (it.sourceId != null) seen.add(String(it.sourceId));
      } catch (_) {
        failed += batch.length;
      }
    }
    state[pluginId] = [...seen].slice(-5000);
    saveImportSeen(state);
    const message = `已导入 ${imported} 条记忆${failed ? `（失败 ${failed} 条）` : ''}`;
    this.compatImports[pluginId] = { at: Date.now(), imported, failed, total, auto, message };
    return { ok: true, imported, failed, total, skipped, auto, message };
  }

  /** 检测到可导入的兼容插件后自动导入一次（增量：只导未导入过的条目）。每个插件每次会话只触发一次。 */
  _maybeAutoImport(detected) {
    if (!this.config.autoImportCompat) return;
    if (!Array.isArray(detected) || !detected.length) return;
    if (!this._autoImportTried) this._autoImportTried = new Set();
    for (const d of detected) {
      if (!d || !d.id) continue;
      const reg = this.compat.registry.find((r) => r.id === d.id);
      if (!reg || !reg.importable) continue;
      if (this._autoImportTried.has(d.id)) continue;
      this._autoImportTried.add(d.id);
      this.importCompat(d.id, { onlyNew: true, auto: true })
        .then((r) => {
          if (r && r.imported > 0) this.log(`[memorybridge] 检测到 ${reg.name}，已自动导入 ${r.imported} 条记忆`);
        })
        .catch((e) => this.log(`[memorybridge] 自动导入 ${reg.name} 失败：${e?.message || e}`));
    }
  }

  setConfig(patch) {
    if (!patch || typeof patch !== 'object') return this.config;
    const next = { ...this.config };
    for (const key of SETTABLE) {
      if (!(key in patch)) continue;
      // 面板回传的打码占位符不覆盖已保存的真实密钥
      if (SECRET_KEYS.includes(key) && patch[key] === '********') continue;
      next[key] = patch[key];
    }
    const prevHost = this.config.ingestHost;
    this.config = sanitize(next);
    saveConfig(this.config);
    this.sink.config = this.config;
    this.updater.config = this.config;
    this.updater.info.source = this.config.updateSource;
    this.updater.info.channel = this.config.updateChannel;
    // 监听地址/令牌变化 → 提示需要重启生效（ingest 服务只在启动时 bind）
    if (prevHost !== this.config.ingestHost) {
      this._hostChanged = true;
    } else {
      this._hostChanged = false;
    }
    return this.config;
  }

  snapshot() {
    try {
      const fromDir = detectCompatByDir(this.config.astrbotDataDir);
      if (fromDir.length) {
        this.compat.report(fromDir);
        this._maybeAutoImport(fromDir);
      }
    } catch (_) { /* 目录不可读则忽略 */ }
    const host = this.config.ingestHost === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1';
    const port = this.config.ingestPort || 5320;
    const companion = (() => {
      try {
        return { ...companionStatus(this.config), last: this.companionState };
      } catch (_) { return { last: this.companionState }; }
    })();
    const masked = { ...this.config };
    for (const key of SECRET_KEYS) masked[key] = masked[key] ? '********' : '';
    return {
      version: this.version,
      selfBase: `${host}:${port}`,
      hostChanged: Boolean(this._hostChanged),
      config: masked,
      source: this.source.snapshot(),
      sink: { baseUrl: this.sink.baseUrl, error: this.sink.lastError },
      stats: this.stats,
      recent: this.recent.slice(0, 20),
      compat: this.compat.snapshot(),
      compatRegistry: this.compat.registry,
      compatImports: this.compatImports,
      companion,
      update: this.updater.snapshot(),
    };
  }

  async dispose() {
    if (this.updateTimer) clearInterval(this.updateTimer);
    this.source.dispose();
  }
}
