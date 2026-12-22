import { timingSafeEqual } from 'node:crypto';

export const API_PREFIX = '/api/memorybridge';
const PREFIX = API_PREFIX;
const MAX_BODY = 64 * 1024;

function send(res, status, body) {
  const data = Buffer.from(JSON.stringify(body));
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(data);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Error('请求体过大')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) { reject(new Error('请求 JSON 格式不正确')); }
    });
    req.on('error', reject);
  });
}

/** 写操作仅接受回环来源，防止记忆库被局域网/公网任意写入。 */
function isLoopback(req) {
  const addr = req.socket?.remoteAddress || '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function headerToken(req) {
  const h = req.headers['x-bridge-token'];
  if (typeof h === 'string' && h) return h;
  const auth = String(req.headers['authorization'] || '').trim();
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  return m ? m[1].trim() : '';
}

/** ingest 来源校验：本机回环直接放行；非本机（ingestHost=0.0.0.0 时）必须携带正确的 ingestToken。 */
function canWrite(req, bridge) {
  if (isLoopback(req)) return true;
  const expected = String(bridge?.config?.ingestToken || '');
  if (!expected) return false;
  const given = headerToken(req);
  if (!given || given.length !== expected.length) return false;
  try { return timingSafeEqual(Buffer.from(given), Buffer.from(expected)); } catch (_) { return false; }
}

export function createApiHandler(bridge) {
  const handler = async (req, res) => {
    // 缓存 Host 头，供 sink 自动探测 dsh-engram 基址
    try { bridge.setHostHint(req.headers?.host); } catch (_) {}
    try {
      const requestUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const path = requestUrl.pathname.replace(/\/+$/, '');
      if (path === `${PREFIX}/status`) {
        if (req.method !== 'GET') return send(res, 405, { ok: false, error: '只支持 GET' });
        return send(res, 200, { ok: true, status: bridge.snapshot() });
      }
      if (path === `${PREFIX}/ingest`) {
        if (req.method !== 'POST') return send(res, 405, { ok: false, error: '只支持 POST' });
        if (!canWrite(req, bridge)) return send(res, 403, { ok: false, error: 'ingest 仅接受本机来源，或携带正确令牌（X-Bridge-Token）' });
        if (!String(req.headers['content-type'] || '').toLowerCase().includes('application/json')) {
          return send(res, 415, { ok: false, error: '需要 application/json' });
        }
        const body = await readJson(req);
        const m = body.message && typeof body.message === 'object' ? body.message : body;
        const text = typeof m.text === 'string' ? m.text : (typeof m.message_str === 'string' ? m.message_str : '');
        if (!text) return send(res, 400, { ok: false, error: '缺少 text 字段' });
        const result = await bridge.ingest({
          text,
          sender: m.sender?.nickname || m.sender_name || m.sender || '',
          sessionId: m.session_id || m.sessionId || m.umo || '',
          platform: m.platform || m.adapter_name || 'astrbot',
          groupId: m.group_id || '',
          timestamp: m.timestamp,
        });
        return send(res, result.ok ? 200 : 502, { ok: result.ok, ...result });
      }
      if (path === `${PREFIX}/compat`) {
        if (req.method !== 'POST') return send(res, 405, { ok: false, error: '只支持 POST' });
        if (!canWrite(req, bridge)) return send(res, 403, { ok: false, error: 'compat 仅接受本机来源，或携带正确令牌（X-Bridge-Token）' });
        const body = await readJson(req);
        const list = Array.isArray(body.plugins) ? body.plugins : (Array.isArray(body) ? body : []);
        const detected = bridge.reportCompat(list);
        return send(res, 200, { ok: true, detected });
      }
      if (path === `${PREFIX}/action`) {
        if (req.method !== 'POST') return send(res, 405, { ok: false, error: '只支持 POST' });
        if (!isLoopback(req)) return send(res, 403, { ok: false, error: '写操作仅接受本机回环来源' });
        if (!String(req.headers['content-type'] || '').toLowerCase().includes('application/json')) {
          return send(res, 415, { ok: false, error: '需要 application/json' });
        }
        const body = await readJson(req);
        let result;
        switch (body.action) {
          case 'refresh':
            result = { ok: true, message: '已刷新' };
            break;
          case 'clearRecent':
            bridge.clearRecent();
            result = { ok: true, message: '最近消息已清空' };
            break;
          case 'setConfig': {
            const config = bridge.setConfig(body.config || {});
            result = { ok: true, message: '配置已保存', config: { ...config, astrbotToken: config.astrbotToken ? '********' : '' } };
            break;
          }
          case 'checkUpdate': {
            const info = await bridge.checkUpdate();
            result = { ok: true, info, message: info.available ? `发现新版本 v${info.latestVersion}（当前 v${bridge.version}）` : info.latestVersion ? `当前 v${bridge.version} 已是最新` : (info.notes || '暂未获取到版本信息') };
            break;
          }
          case 'applyUpdate': {
            result = await bridge.applyUpdate();
            break;
          }
          case 'compatImport': {
            try {
              result = await bridge.importCompat(String(body.pluginId || ''), { onlyNew: body.all !== true });
              result = { ok: true, message: result.message || '导入完成', detail: result };
            } catch (e) {
              result = { ok: false, error: String(e?.message || e), message: String(e?.message || e) };
            }
            break;
          }
          case 'ingestTest': {
            result = await bridge.ingest({
              text: typeof body.text === 'string' && body.text ? body.text : '[测试] 记忆宫殿桥接器写入自检',
              sender: 'memorybridge-self-test',
              platform: 'self-test',
              sessionId: 'self-test',
            });
            result = { ok: true, message: '已尝试写入一条测试记忆', detail: result };
            break;
          }
          case 'installCompanion': {
            try {
              result = await bridge.installCompanion({ sync: body.sync !== false, reload: body.reload !== false });
              result = { ...result, message: result.message || (result.ok ? '配套插件已安装并配置' : '配套插件安装失败') };
            } catch (e) {
              result = { ok: false, message: String(e?.message || e), error: String(e?.message || e) };
            }
            break;
          }
          case 'reloadAstrBot': {
            try {
              result = await bridge.reloadCompanion();
              result = { ...result, message: result.message || (result.ok ? '已重载配套插件' : '重载失败') };
            } catch (e) {
              result = { ok: false, message: String(e?.message || e), error: String(e?.message || e) };
            }
            break;
          }
          default:
            return send(res, 400, { ok: false, error: '未知操作' });
        }
        return send(res, 200, { ok: result.ok !== false, ...result, status: bridge.snapshot() });
      }
      return send(res, 404, { ok: false, error: 'Not found' });
    } catch (error) {
      return send(res, 500, { ok: false, error: String(error?.message || error) });
    }
  };
  handler.dispose = () => {};
  return handler;
}
