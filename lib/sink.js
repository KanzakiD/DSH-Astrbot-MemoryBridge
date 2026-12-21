/**
 * 写入 dsh-engram 记忆宫殿。
 * 通过进程内调用 dsh-engram 注册的 engram_save 工具完成写入——
 * 不再走 HTTP 回环（DSH webServer 的 /api 路由对外部请求有会话鉴权，会 401）；
 * engram_save 工具内部已做协议剥离 + 密钥脱敏，并支持批量（≤10 条）。
 */

const TOOL_NAME = 'engram_save';

export class EngramSink {
  constructor({ ctx, config, log }) {
    this.ctx = ctx;
    this.config = config;
    this.log = log || (() => {});
    this.lastError = null;
    this.toolAvailable = null;
  }

  /** 取 dsh-engram 注册的 engram_save 工具（进程内）。 */
  _tool() {
    if (this.toolAvailable !== null) return this.toolAvailable;
    try {
      const tools = this.ctx?.tools;
      const get = tools && typeof tools.get === 'function' ? tools.get.bind(tools) : null;
      const tool = get ? get(TOOL_NAME) : null;
      this.toolAvailable = tool && typeof tool.execute === 'function' ? tool : null;
    } catch (_) {
      this.toolAvailable = null;
    }
    return this.toolAvailable;
  }

  /** 把一批记忆记录写入记忆宫殿，返回 engram_save 的结果视图。exec 可传 { agent: { id } } 作为来源会话。 */
  async write(records, { scope, exec } = {}) {
    const tool = this._tool();
    if (!tool) {
      const err = new Error('未找到 dsh-engram 的 engram_save 工具，请确认已安装并启用 dsh-engram');
      this.lastError = err.message;
      throw err;
    }
    const targetScope = scope || this.config.scope || 'user';
    const items = (records || []).map((r) => ({
      content: r.content,
      kind: r.kind || this.config.defaultKind || 'episode',
      ...(typeof r.importance === 'number' ? { importance: r.importance } : {}),
    }));
    try {
      const result = await tool.execute({ scope: targetScope, items }, exec || {});
      this.lastError = null;
      return result;
    } catch (e) {
      this.lastError = String(e?.message || e);
      throw e;
    }
  }
}
