import http from 'node:http';

const DEFAULT_LOCAL_PORT = 6185;

/**
 * AstrBot 来源探测与状态。
 * 说明：AstrBot 不对外提供可订阅的消息 WebSocket（其 /live-chat/ws 是 WebChat 的 JWT 通道），
 * 因此消息实时监听由「配套 AstrBot 转发插件」完成——它在 AstrBot 内 hook 消息事件，
 * POST 到桥接器独立回环 ingest 服务（见 index.js）。
 * 本模块只负责：探测本机是否有 AstrBot（优先本机、命中默认本地），以及跟踪 ingest 活跃度。
 */
export class AstrBotSource {
  constructor({ config, log }) {
    this.config = config;
    this.log = log || (() => {});
    this.localDetected = false;
    this.lastIngestAt = null;
    this.lastError = null;
  }

  _httpGet(url, timeout = 2500) {
    return new Promise((resolve) => {
      let u;
      try { u = new URL(url); } catch (_) { return resolve(null); }
      const req = http.request({ host: u.hostname, port: u.port || 80, path: `${u.pathname}${u.search}`, method: 'GET', timeout }, (res) => {
        res.resume();
        res.on('end', () => resolve(res));
      });
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.on('error', () => resolve(null));
      req.end();
    });
  }

  httpBase() {
    if (this.config.astrbotHttpBase) return String(this.config.astrbotHttpBase).replace(/\/+$/, '');
    return `http://127.0.0.1:${DEFAULT_LOCAL_PORT}/api/v1`;
  }

  /** 探测本机 AstrBot。 */
  async probeLocal() {
    const base = this.httpBase();
    const res = await this._httpGet(`${base}/openapi.json`, 2500);
    this.localDetected = Boolean(res && res.statusCode > 0 && res.statusCode < 500);
    return this.localDetected;
  }

  async start() {
    if (this.config.autoDetectLocal) {
      try { await this.probeLocal(); } catch (_) { this.localDetected = false; }
    }
  }

  /** 配套插件上报了一条消息，标记活跃。 */
  markIngest() {
    this.lastIngestAt = Date.now();
  }

  dispose() {}

  snapshot() {
    return {
      localDetected: this.localDetected,
      lastIngestAt: this.lastIngestAt,
      ingestPort: this.config.ingestPort || 5320,
      error: this.lastError,
    };
  }
}
