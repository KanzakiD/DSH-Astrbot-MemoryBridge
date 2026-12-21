import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemoryBridge } from './lib/bridge.js';
import { createApiHandler, API_PREFIX } from './lib/http-api.js';

export const name = 'dsh-astrbot-memorybridge';
export const inject = ['webServer'];

const __dirname = dirname(fileURLToPath(import.meta.url));
let VERSION = '';
try {
  VERSION = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8')).version || '';
} catch (_) {}

export function apply(ctx, config) {
  const log = (...args) => { try { ctx.log?.(...args); } catch (_) {} };
  const bridge = new MemoryBridge({ ctx, config, log, version: VERSION });
  const apiHandler = createApiHandler(bridge);
  const unregister = ctx.webServer.register({ kind: 'prefix', path: API_PREFIX, handler: apiHandler });
  bridge.start().catch((e) => log(`[memorybridge] 启动失败：${e?.message || e}`));

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    try { unregister?.(); } catch (_) {}
    try { apiHandler.dispose?.(); } catch (_) {}
    Promise.resolve(bridge.dispose()).catch(() => {});
  };
  ctx.effect(() => dispose, `${name}: bridge, route and listeners`);
}
