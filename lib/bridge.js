import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { loadConfig, saveConfig, sanitize } from './config.js';
import { redactText } from './redact.js';
import { EngramSink } from './sink.js';
import { AstrBotSource } from './astrbot-source.js';
import { Updater, PACKAGE_NAME } from './updater.js';
import { CompatTracker } from './compat.js';

const execFileAsync = promisify(execFile);
const MAX_RECENT = 50;

/** 允许面板修改的配置键白名单。 */
const SETTABLE = [
  'sourceMode', 'astrbotWsUrl', 'astrbotToken', 'astrbotHttpBase', 'autoDetectLocal', 'ingestPort',
  'scope', 'defaultKind', 'minConfidence', 'redact', 'maxContentLen', 'engramApiBase',
  'updateChannel', 'updateSource', 'autoUpdate', 'checkIntervalMs',
];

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
  }

  setHostHint(host) {
    if (host) this.hostHint = String(host);
  }

  async start() {
    await this.source.start();
    const interval = this.config.checkIntervalMs;
    this.updateTimer = setInterval(() => { this.checkUpdate().catch(() => {}); }, interval);
    setTimeout(() => { this.checkUpdate().catch(() => {}); }, 8000);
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

  async applyUpdate() {
    const info = this.updater.snapshot();
    if (!info.available) return { ok: false, error: '当前已是最新版本' };
    const tag = info.latestTag || info.latestVersion;
    const command = `dsh plugin add ${PACKAGE_NAME}@${tag}`;
    const dsh = await this.updater.findDsh();
    if (!dsh) {
      return { ok: false, manual: true, command, error: '未找到 dsh 命令，请手动执行更新' };
    }
    try {
      await execFileAsync(dsh, ['plugin', 'add', `${PACKAGE_NAME}@${tag}`], { timeout: 300000, windowsHide: true });
      return { ok: true, message: `已触发更新到 v${tag}，重启 DSH 后生效` };
    } catch (e) {
      return { ok: false, manual: true, command, error: `自动更新失败：${String(e?.message || e)}` };
    }
  }

  /** 接收配套插件上报的兼容插件命中列表。 */
  reportCompat(rawList) {
    this.compat.report(rawList);
    return this.compat.snapshot();
  }

  /** 清空面板「最近消息」（仅内存列表，不影响记忆宫殿已落库数据）。 */
  clearRecent() {
    this.recent = [];
    return this.recent;
  }

  setConfig(patch) {
    if (!patch || typeof patch !== 'object') return this.config;
    const next = { ...this.config };
    for (const key of SETTABLE) {
      if (key in patch) next[key] = patch[key];
    }
    this.config = sanitize(next);
    saveConfig(this.config);
    this.sink.config = this.config;
    this.updater.config = this.config;
    this.updater.info.source = this.config.updateSource;
    this.updater.info.channel = this.config.updateChannel;
    return this.config;
  }

  snapshot() {
    return {
      version: this.version,
      selfBase: `127.0.0.1:${this.config.ingestPort || 5320}`,
      config: { ...this.config, astrbotToken: this.config.astrbotToken ? '********' : '' },
      source: this.source.snapshot(),
      sink: { baseUrl: this.sink.baseUrl, error: this.sink.lastError },
      stats: this.stats,
      recent: this.recent.slice(0, 20),
      compat: this.compat.snapshot(),
      compatRegistry: this.compat.registry,
      update: this.updater.snapshot(),
    };
  }

  async dispose() {
    if (this.updateTimer) clearInterval(this.updateTimer);
    this.source.dispose();
  }
}
