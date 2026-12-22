import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const PLUGIN_NAME = 'dsh-astrbot-memorybridge';
export const PLUGIN_ID = 'dsh-astrbot-memorybridge';

export const DEFAULTS = {
  sourceMode: 'auto',          // auto | local | cloud | off
  astrbotWsUrl: '',
  astrbotToken: '',
  astrbotHttpBase: '',
  autoDetectLocal: true,
  astrbotDataDir: '',         // AstrBot 数据目录（默认 ~/.astrbot/data），用于读取兼容插件数据库
  ingestPort: 5320,            // 桥接器独立 ingest 服务端口（配套插件连这里，免 DSH 鉴权）
  ingestHost: '127.0.0.1',    // 监听地址：127.0.0.1=仅本机 | 0.0.0.0=局域网（需同时配置 ingestToken）
  ingestToken: '',            // ingest 访问令牌：非本机来源必须携带（同时写入配套插件配置）
  autoInstallCompanion: true, // 启动时自动把配套插件投放并配置到本机 AstrBot（若已探测到）
  astrbotApiKey: '',          // AstrBot OpenAPI Key（abk_，plugin 权限）：用于自动重载配套插件
  autoImportCompat: true,     // 检测到可导入的兼容插件后，自动导入其记忆（增量：只导未导过的条目）
  scope: 'user',              // user | project | shared（私人宫殿默认，无会话 cwd 依赖）
  defaultKind: 'episode',      // fact | preference | decision | episode | skill
  minConfidence: 0.3,
  redact: true,
  maxContentLen: 2000,
  engramApiBase: '',
  updateChannel: 'stable',     // stable | prerelease
  updateSource: 'mirror',      // mirror | github | npm
  autoUpdate: false,
  checkIntervalMs: 21600000,   // 6h
};

const VALID = {
  sourceMode: ['auto', 'local', 'cloud', 'off'],
  scope: ['user', 'project', 'shared'],
  defaultKind: ['fact', 'preference', 'decision', 'episode', 'skill'],
  updateChannel: ['stable', 'prerelease'],
  updateSource: ['mirror', 'github', 'npm'],
  ingestHost: ['127.0.0.1', '0.0.0.0'],
};

export function dataDir() {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh');
  return join(home, 'plugins-data', PLUGIN_NAME);
}

export function ensureDataDir() {
  const dir = dataDir();
  try { if (!existsSync(dir)) mkdirSync(dir, { recursive: true }); } catch (_) {}
  return dir;
}

function configPath() {
  return join(dataDir(), 'config.json');
}

/** 合并优先级：面板持久化配置 > cordis.patch.yml 的 config > 内置默认值。 */
export function loadConfig(ctxConfig = {}) {
  const fromPatch = (ctxConfig && typeof ctxConfig === 'object' && !Array.isArray(ctxConfig)) ? ctxConfig : {};
  let saved = {};
  try {
    const p = configPath();
    if (existsSync(p)) saved = JSON.parse(readFileSync(p, 'utf8'));
  } catch (_) {}
  const merged = { ...DEFAULTS, ...fromPatch, ...saved };
  return sanitize(merged);
}

export function sanitize(config) {
  const out = { ...config };
  for (const [key, allowed] of Object.entries(VALID)) {
    if (!allowed.includes(out[key])) out[key] = DEFAULTS[key];
  }
  if (typeof out.minConfidence !== 'number' || !Number.isFinite(out.minConfidence)) out.minConfidence = DEFAULTS.minConfidence;
  if (typeof out.maxContentLen !== 'number' || out.maxContentLen < 1) out.maxContentLen = DEFAULTS.maxContentLen;
  if (typeof out.checkIntervalMs !== 'number' || out.checkIntervalMs < 60000) out.checkIntervalMs = DEFAULTS.checkIntervalMs;
  out.redact = Boolean(out.redact);
  out.autoUpdate = Boolean(out.autoUpdate);
  out.autoDetectLocal = Boolean(out.autoDetectLocal);
  out.autoInstallCompanion = Boolean(out.autoInstallCompanion);
  out.autoImportCompat = Boolean(out.autoImportCompat);
  out.ingestHost = out.ingestHost === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1';
  return out;
}

export function saveConfig(config) {
  try {
    ensureDataDir();
    writeFileSync(configPath(), JSON.stringify(sanitize(config), null, 2), 'utf8');
    return true;
  } catch (_) {
    return false;
  }
}
