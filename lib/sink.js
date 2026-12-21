import { randomUUID } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';

const IMPORT_PATH = '/api/engram/import';
const HEALTH_PATH = '/api/engram/health';

/**
 * 写入 dsh-engram 记忆宫殿（回环 HTTP API）。
 * 通过 POST /api/engram/import 落库，body 为 dsh-engram 的 ExportData 结构。
 */
export class EngramSink {
  constructor({ config, log }) {
    this.config = config;
    this.log = log || (() => {});
    this.baseUrl = '';
    this.lastError = null;
  }

  async resolveBase(hostHint) {
    if (this.config.engramApiBase) {
      this.baseUrl = String(this.config.engramApiBase).replace(/\/+$/, '');
      return this.baseUrl;
    }
    const candidates = [];
    if (hostHint) candidates.push(hostHint.includes('://') ? hostHint : `http://${hostHint}`);
    const envPorts = [process.env.DSH_PORT, process.env.DSH_WEBSERVER_PORT, process.env.PORT];
    for (const p of envPorts) if (p) candidates.push(`http://127.0.0.1:${p}`);
    for (const p of [5320, 6185, 3000, 8080]) candidates.push(`http://127.0.0.1:${p}`);
    for (const base of candidates) {
      if (await this._probe(base)) {
        this.baseUrl = base.replace(/\/+$/, '');
        return this.baseUrl;
      }
    }
    this.baseUrl = '';
    return '';
  }

  async _probe(base) {
    try {
      const res = await this._request('GET', `${base}${HEALTH_PATH}`);
      return Boolean(res && res.status > 0 && res.status < 500);
    } catch (_) {
      return false;
    }
  }

  _request(method, url, body, timeout = 6000) {
    return new Promise((resolve, reject) => {
      let u;
      try { u = new URL(url); } catch (_) { return reject(new Error(`无效地址：${url}`)); }
      const lib = u.protocol === 'https:' ? https : http;
      const payload = body == null ? null : Buffer.from(JSON.stringify(body), 'utf8');
      const headers = { Accept: 'application/json' };
      if (payload) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = String(payload.length); }
      const req = lib.request(
        { host: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: `${u.pathname}${u.search}`, method, headers, timeout },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            let json = null;
            try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) {}
            resolve({ status: res.statusCode, json });
          });
          res.on('error', reject);
        },
      );
      req.on('timeout', () => req.destroy(new Error('请求超时')));
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
  }

  /** 把一批记忆记录写入记忆宫殿，返回 dsh-engram 的 import 结果。 */
  async write(records, { scope, hostHint } = {}) {
    const base = this.baseUrl || await this.resolveBase(hostHint);
    if (!base) {
      const err = new Error('无法定位 dsh-engram 回环 API，请在面板设置 engramApiBase');
      this.lastError = err.message;
      throw err;
    }
    const now = Date.now();
    const targetScope = scope || this.config.scope || 'project';
    const data = {
      exportedAt: now,
      records: records.map((r) => {
        const id = randomUUID();
        return {
          id,
          memoryId: randomUUID(),
          scope: r.scope || targetScope,
          kind: r.kind || this.config.defaultKind || 'episode',
          content: r.content,
          importance: typeof r.importance === 'number' ? r.importance : 0.4,
          confidence: typeof r.confidence === 'number' ? r.confidence : 0.5,
          status: 'active',
          createdAt: r.createdAt || now,
          lastAccessedAt: r.lastAccessedAt || now,
          accessCount: 0,
          sourceSessionId: r.sessionId ? `astrbot:${r.sessionId}` : null,
          sourceRound: null,
          sourceSeq: null,
        };
      }),
      edges: [],
    };
    const res = await this._request('POST', `${base}${IMPORT_PATH}`, { data, scope: targetScope, format: 'json' });
    if (!res || res.status >= 400) {
      const err = new Error(`写入记忆宫殿失败（HTTP ${res?.status ?? 'N/A'}）：${res?.json?.error || res?.json?.message || '未知错误'}`);
      this.lastError = err.message;
      throw err;
    }
    this.lastError = null;
    return res.json;
  }
}
