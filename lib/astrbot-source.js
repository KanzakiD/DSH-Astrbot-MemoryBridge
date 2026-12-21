import http from 'node:http';

const DEFAULT_LOCAL_PORT = 6185;
const WS_PATH = '/api/message';

/** 从 AstrBot WebSocket 消息事件里提取文本。AstrBot 消息可能是 message_str 或 message 链。 */
function extractText(any) {
  if (any == null) return '';
  if (typeof any === 'string') return any.trim();
  if (typeof any.message_str === 'string') return any.message_str.trim();
  if (Array.isArray(any.message)) {
    const parts = [];
    for (const seg of any.message) {
      if (!seg || typeof seg !== 'object') continue;
      if (typeof seg.text === 'string') parts.push(seg.text);
      else if (seg.type === 'plain' && typeof seg.data?.text === 'string') parts.push(seg.data.text);
      else if (typeof seg.data?.text === 'string') parts.push(seg.data.text);
      else if (typeof seg.data?.title === 'string') parts.push(seg.data.title);
    }
    return parts.join('').trim();
  }
  if (typeof any.text === 'string') return any.text.trim();
  if (typeof any.content === 'string') return any.content.trim();
  return '';
}

function pickSender(any) {
  if (!any || typeof any !== 'object') return '';
  const sender = any.sender;
  if (sender && typeof sender === 'object') return sender.nickname || sender.user_id || sender.username || '';
  return any.sender_name || any.username || any.user_id || any.nickname || '';
}

/**
 * AstrBot 消息来源适配器：
 * - probeLocal()：探测本机 127.0.0.1:6185 是否有 AstrBot（用于「优先本机、命中默认本地」）。
 * - start()：按配置建立 WebSocket 连接（Node 22+ 内置 WebSocket，零依赖）。
 * - 断线自动重连（5s 退避），收到消息后回调 onMessage。
 */
export class AstrBotSource {
  constructor({ config, log, onMessage }) {
    this.config = config;
    this.log = log || (() => {});
    this.onMessage = onMessage;
    this.ws = null;
    this.disposed = false;
    this.reconnectTimer = null;
    this.connected = false;
    this.localDetected = false;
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

  wsUrl() {
    if (this.config.astrbotWsUrl) return String(this.config.astrbotWsUrl);
    try {
      const u = new URL(this.httpBase());
      return `ws://${u.host}${WS_PATH}`;
    } catch (_) {
      return `ws://127.0.0.1:${DEFAULT_LOCAL_PORT}${WS_PATH}`;
    }
  }

  async start() {
    if (this.config.autoDetectLocal) {
      try { await this.probeLocal(); } catch (_) { this.localDetected = false; }
    }
    if (this.config.sourceMode === 'off') {
      this.log('[astrbot] 监听已关闭（sourceMode=off）');
      return;
    }
    this._connect();
  }

  _connect() {
    if (this.disposed || this.config.sourceMode === 'off') return;
    const url = this.wsUrl();
    let ws;
    try {
      if (typeof WebSocket !== 'function') throw new Error('运行环境不支持 WebSocket');
      ws = new WebSocket(url);
    } catch (e) {
      this.lastError = String(e?.message || e);
      this._scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.connected = true;
      this.lastError = null;
      this.log(`[astrbot] 已连接消息通道 ${url}`);
    };
    ws.onmessage = (event) => {
      try { this._handle(String(event.data)); } catch (_) {}
    };
    ws.onerror = () => {
      this.lastError = 'AstrBot 消息通道连接错误';
    };
    ws.onclose = () => {
      this.connected = false;
      this.log('[astrbot] 消息通道断开，5 秒后重连');
      this._scheduleReconnect();
    };
  }

  _scheduleReconnect() {
    if (this.disposed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this._connect();
    }, 5000);
  }

  _handle(raw) {
    let data;
    try { data = JSON.parse(raw); } catch (_) { return; }
    if (!data || typeof data !== 'object') return;
    const inner = data.data || data.message || data;
    const text = extractText(inner);
    if (!text) return;
    const message = {
      text,
      sender: pickSender(inner),
      sessionId: inner.session_id || inner.sessionId || inner.umo || inner.group_id || inner.user_id || '',
      platform: inner.platform || inner.adapter_name || inner.platform_name || 'astrbot',
      groupId: inner.group_id || '',
      timestamp: typeof inner.timestamp === 'number' ? inner.timestamp : Date.now(),
    };
    this.onMessage?.(message);
  }

  dispose() {
    this.disposed = true;
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    try { this.ws?.close(); } catch (_) {}
    this.ws = null;
    this.connected = false;
  }

  snapshot() {
    return { connected: this.connected, localDetected: this.localDetected, url: this.wsUrl(), error: this.lastError };
  }
}
