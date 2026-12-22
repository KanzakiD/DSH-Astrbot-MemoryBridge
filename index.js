import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemoryBridge } from './lib/bridge.js';
import { createApiHandler, API_PREFIX } from './lib/http-api.js';

export const name = 'dsh-astrbot-memorybridge';
export const inject = ['webServer', 'tools'];

const __dirname = dirname(fileURLToPath(import.meta.url));
let VERSION = '';
try {
  VERSION = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8')).version || '';
} catch (_) {}

export function apply(ctx, config) {
  const log = (...args) => { try { ctx.log?.(...args); } catch (_) {} };
  const bridge = new MemoryBridge({ ctx, config, log, version: VERSION });
  const apiHandler = createApiHandler(bridge);

  // 1. DSH webServer 路由：供面板（renderer 会话）访问
  const unregister = ctx.webServer.register({ kind: 'prefix', path: API_PREFIX, handler: apiHandler });

  // 2. 独立 HTTP 服务：供配套 AstrBot 转发插件 ingest / 兼容上报（免 DSH 鉴权）
  const ingestPort = Number(bridge.config.ingestPort) || 5320;
  const ingestHost = bridge.config.ingestHost === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1';
  const standalone = createServer(apiHandler);
  standalone.on('error', (e) => log(`[memorybridge] ingest 服务启动失败：${e?.message || e}`));
  standalone.listen(ingestPort, ingestHost, () => {
    log(`[memorybridge] ingest 服务已监听 http://${ingestHost}:${ingestPort}`);
    if (ingestHost === '0.0.0.0' && !bridge.config.ingestToken) {
      log('[memorybridge] ⚠️ 已绑定 0.0.0.0 但未配置 ingestToken：非本机请求会被拒绝，请在面板设置 ingest 令牌');
    }
  });

  bridge.start().catch((e) => log(`[memorybridge] 启动失败：${e?.message || e}`));

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    try { unregister?.(); } catch (_) {}
    try { apiHandler.dispose?.(); } catch (_) {}
    try { standalone.close(); } catch (_) {}
    Promise.resolve(bridge.dispose()).catch(() => {});
  };
  ctx.effect(() => dispose, `${name}: bridge, routes and ingest server`);
}
