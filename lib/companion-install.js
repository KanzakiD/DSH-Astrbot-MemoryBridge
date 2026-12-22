import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 配套 AstrBot 转发插件的「自动投放」模块。
 *
 * 职责：把 companion/astrbot_plugin_memory_bridge 的文件复制进 AstrBot 的
 * plugins 目录、写入 ingest_url / ingest_token 配置，并在配置了 AstrBot API Key
 * 时调用 OpenAPI 自动重载该插件（免去手动到 AstrBot 后台点重载）。
 *
 * 设计原则：只碰「我们自己的插件目录 + 它自己的配置文件」，不删除/不改动其他插件。
 */

const HERE = dirname(fileURLToPath(import.meta.url));
export const COMPANION_ID = 'astrbot_plugin_memory_bridge';
const FILES = ['main.py', 'metadata.yaml', '_conf_schema.json', 'requirements.txt'];

function expandHome(p) {
  const s = String(p || '');
  if (!s) return s;
  if (s === '~') return homedir();
  if (s.startsWith('~/') || s.startsWith('~\\')) return join(homedir(), s.slice(2));
  return s;
}

export function resolveAstrBotDataDir(dataDir) {
  const raw = dataDir || process.env.ASTRBOT_DATA_DIR || '';
  if (raw) return expandHome(raw);
  return join(homedir(), '.astrbot', 'data');
}

export function companionSourceDir() {
  return join(HERE, '..', 'companion', COMPANION_ID);
}

function paths(config = {}) {
  const dataDir = resolveAstrBotDataDir(config.astrbotDataDir);
  return {
    dataDir,
    pluginsDir: join(dataDir, 'plugins'),
    targetDir: join(dataDir, 'plugins', COMPANION_ID),
    configDir: join(dataDir, 'config'),
    configFile: join(dataDir, 'config', `${COMPANION_ID}_config.json`),
  };
}

/** 本机 AstrBot 期望配套插件填的 ingest 基址（与桥接器监听地址对应）。 */
export function expectedIngestUrl(config = {}) {
  const port = Number(config.ingestPort) || 5320;
  return `http://127.0.0.1:${port}`;
}

function readConfigFile(file) {
  try {
    if (!existsSync(file)) return null;
    const raw = readFileSync(file, 'utf8');
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' ? obj : {};
  } catch (_) { return null; }
}

/** 配套插件当前在本机 AstrBot 里的安装/配置状态（供面板与自动投放判断）。 */
export function companionStatus(config = {}) {
  const p = paths(config);
  const src = companionSourceDir();
  let sourceAvailable = false;
  try { sourceAvailable = existsSync(join(src, 'main.py')); } catch (_) {}

  let astrbotDirExists = false;
  try { astrbotDirExists = existsSync(p.pluginsDir) || existsSync(p.dataDir); } catch (_) {}

  let installed = false;
  const stale = [];
  try {
    installed = existsSync(join(p.targetDir, 'main.py'));
    if (installed) {
      for (const f of FILES) {
        const s = join(src, f);
        const t = join(p.targetDir, f);
        if (!existsSync(t)) { stale.push(f); continue; }
        try { if (readFileSync(s, 'utf8') !== readFileSync(t, 'utf8')) stale.push(f); } catch (_) {}
      }
    }
  } catch (_) {}

  const cfg = readConfigFile(p.configFile);
  const desired = expectedIngestUrl(config);
  const cfgUrl = cfg && typeof cfg.ingest_url === 'string' ? cfg.ingest_url : '';
  const cfgToken = cfg && typeof cfg.ingest_token === 'string' ? cfg.ingest_token : '';

  return {
    id: COMPANION_ID,
    sourceAvailable,
    astrbotDirExists,
    installed,
    upToDate: installed && stale.length === 0,
    stale,
    targetDir: p.targetDir,
    configFile: p.configFile,
    configured: Boolean(cfg && cfgUrl),
    ingestUrl: cfgUrl,
    desiredIngestUrl: desired,
    tokenConfigured: Boolean(cfgToken),
    apiKeyConfigured: Boolean(config.astrbotApiKey),
  };
}

/**
 * 把配套插件投放到 AstrBot 目录并写配置。
 * @param {object} config 桥接器配置
 * @param {{ sync?: boolean }} opts sync=true 时用当前桥接器配置覆盖 ingest_url/ingest_token（手动修复按钮用）
 */
export function installCompanion(config = {}, { sync = false } = {}) {
  const p = paths(config);
  const st = companionStatus(config);
  if (!st.sourceAvailable) {
    return { ok: false, error: '插件包内缺少 companion/astrbot_plugin_memory_bridge（安装包不完整）' };
  }
  if (!existsSync(p.dataDir) && !existsSync(p.pluginsDir)) {
    return { ok: false, error: `未找到 AstrBot 数据目录：${p.dataDir}（可配置 astrbotDataDir 指向它）` };
  }
  try {
    if (!existsSync(p.targetDir)) mkdirSync(p.targetDir, { recursive: true });
    const copied = [];
    for (const f of FILES) {
      const s = join(companionSourceDir(), f);
      const t = join(p.targetDir, f);
      try {
        if (!existsSync(t) || readFileSync(s, 'utf8') !== readFileSync(t, 'utf8')) {
          copyFileSync(s, t);
          copied.push(f);
        }
      } catch (_) { /* 单个文件失败不阻断其余 */ }
    }

    // 配置：默认只补缺，不覆盖用户已有设置；sync=true 时按桥接器当前设置同步
    if (!existsSync(p.configDir)) mkdirSync(p.configDir, { recursive: true });
    const existing = readConfigFile(p.configFile) || {};
    const next = { ...existing };
    const desired = expectedIngestUrl(config);
    let configChanged = false;
    if (sync || !next.ingest_url) {
      if (next.ingest_url !== desired) { next.ingest_url = desired; configChanged = true; }
    }
    const token = String(config.ingestToken || '');
    if (sync || (!('ingest_token' in next) && token)) {
      if (next.ingest_token !== token) { next.ingest_token = token; configChanged = true; }
    }
    if (configChanged || !existsSync(p.configFile)) {
      writeFileSync(p.configFile, JSON.stringify(next, null, 2), 'utf8');
    }

    return {
      ok: true,
      changed: copied.length > 0 || configChanged,
      copied,
      configFile: p.configFile,
      ingestUrl: next.ingest_url || '',
    };
  } catch (e) {
    return { ok: false, error: `投放配套插件失败：${String(e?.message || e)}` };
  }
}

function astrbotApiBase(config = {}) {
  const raw = String(config.astrbotHttpBase || '').trim();
  if (!raw) return 'http://127.0.0.1:6185/api/v1';
  const base = raw.replace(/\/+$/, '');
  return /\/api\/v1$/.test(base) ? base : `${base}/api/v1`;
}

/** 用 AstrBot OpenAPI 自动重载配套插件（需插件权限的 API Key）。 */
export async function reloadAstrBotCompanion(config = {}) {
  const key = String(config.astrbotApiKey || '').trim();
  if (!key) {
    return { ok: false, needKey: true, message: '未配置 AstrBot API Key，无法自动重载插件（请在 AstrBot 后台生成带 plugin 权限的 Key 后填入，或在 AstrBot 插件管理里手动点一次重载）' };
  }
  const base = astrbotApiBase(config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${base}/plugins/reload`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ plugin_id: COMPANION_ID }),
      signal: controller.signal,
    });
    let bodyText = '';
    try { bodyText = await res.text(); } catch (_) {}
    if (res.ok) {
      return { ok: true, message: '已通过 AstrBot API 自动重载配套插件' };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, status: res.status, message: `AstrBot 拒绝了重载请求（HTTP ${res.status}）：请确认 API Key 有效且包含 plugin 权限` };
    }
    return { ok: false, status: res.status, message: `AstrBot 重载接口返回 HTTP ${res.status}${bodyText ? `：${bodyText.slice(0, 120)}` : ''}` };
  } catch (e) {
    return { ok: false, error: String(e?.message || e), message: `调用 AstrBot 重载接口失败：${String(e?.message || e)}` };
  } finally {
    clearTimeout(timer);
  }
}
