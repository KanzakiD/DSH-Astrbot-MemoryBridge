window.__ModuleLoader__.load({
  id: 'dsh-astrbot-memorybridge',
  factory: (require) => {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;
    const NS = 'memoryBridge';
    const API = '/api/memorybridge';
    const PANEL_ID = 'astrbot-memorybridge';

    const ZH = {
      section: '记忆宫殿桥接器', title: '记忆宫殿桥接器', subtitle: '监听 AstrBot（本机/云端）消息流，写入 dsh-engram 记忆宫殿',
      connection: 'AstrBot 连接', connected: '已连接', disconnected: '未连接', connecting: '连接中…',
      localDetected: '已探测到本机 AstrBot', localNotDetected: '未探测到本机 AstrBot（请确认 6185 端口）',
      sourceMode: '监听模式', modeAuto: '自动（优先本机）', modeLocal: '本机', modeCloud: '云端', modeOff: '关闭',
      wsUrl: 'WebSocket 地址', wsUrlHint: 'sourceMode=cloud 时使用，如 ws://host:6185/api/message',
      token: '通道令牌', tokenHint: '可选；AstrBot 消息事件通道需要鉴权时填写', testConnection: '测试写入', testDone: '已尝试写入一条测试记忆',
      stats: '桥接统计', received: '已接收', written: '已写入', failed: '写入失败', lastAt: '最近活动',
      recent: '最近消息', noRecent: '暂无消息', empty: '（空）', clearRecent: '清空',
      compat: '兼容插件', compatHint: '检测 AstrBot 里的记忆相关插件；检测到后自动导入记忆（增量去重，可关闭），也可手动补导',
      autoImportCompat: '检测到后自动导入', autoTag: '自动导入', skippedHint: '跳过已导入',
      detected: '已检测到', supported: '支持列表',
      compatNone: '暂未检测到（需安装配套转发插件，且目标插件已装入 AstrBot）',
      notDetected: '未检测到', memoryOverlap: '记忆重叠', importMemories: '导入记忆', importedCount: '已导入',
      selfBase: '回连地址（配套插件的 ingest_url）', selfBaseHint: '同机部署时由本插件自动写入配套插件配置，无需手填；跨机时填 DSH 所在机器的可达地址',
      companion: '配套 AstrBot 插件', companionHint: 'DSH 装上后会把转发插件自动投放到本机 AstrBot 并写好配置；填了 API Key 还会自动重载。未填则在 AstrBot 插件管理里点一次重载即可。',
      companionMissing: '未安装', companionReady: '已安装并配置', companionOutdated: '需更新', companionNotConfigured: '未写 ingest_url',
      companionNoAstrbot: '未找到本机 AstrBot 数据目录', installCompanion: '安装 / 修复配套插件', autoInstallCompanion: '启动时自动投放配套插件',
      companionNoAstrbotHint: '把本插件装到 AstrBot 所在机器，或在设置里填 astrbotDataDir 指向 AstrBot 数据目录；也可在 AstrBot 插件管理里手动上传 companion/astrbot_plugin_memory_bridge',
      ingestHost: 'ingest 监听地址', ingestHostLocal: '仅本机 127.0.0.1', ingestHostLan: '局域网 0.0.0.0（需令牌）',
      ingestToken: 'ingest 令牌', ingestTokenHint: '非本机来源必填；同机部署可留空',
      astrbotApiKey: 'AstrBot API Key（自动重载）', astrbotApiKeyHint: '在 AstrBot 后台生成带 plugin 权限的 Key（abk_ 开头），填了才能自动重载配套插件',
      hostChangedHint: '监听地址已变更，重启 DSH 后生效',
      ingestActive: '消息通道活跃，最近收到', ingestWaiting: '等待消息（需安装配套 AstrBot 转发插件）',
      settings: '记忆设置', scope: '落库范围', scopeUser: '私人宫殿', scopeProject: '项目宫殿', scopeShared: '共享暂存区',
      kind: '默认类型', kindFact: '事实', kindPreference: '偏好', kindDecision: '决策', kindEpisode: '情景', kindSkill: '技法',
      minConfidence: '置信度下限', redact: '入库前脱敏', redactHint: '清洗密钥、手机号、身份证等敏感信息',
      maxContentLen: '正文上限（字符）', engramApiBase: '记忆宫殿 API 基址', engramApiBaseHint: '留空自动探测；如 http://127.0.0.1:5320',
      save: '保存设置', saved: '设置已保存',
      update: '版本更新', currentVersion: '当前版本', latestVersion: '最新版本', check: '检查更新', checking: '检查中…',
      apply: '更新到', upToDate: '已是最新', notChecked: '尚未检查', autoUpdate: '自动更新', autoUpdateHint: '发现新版本时自动触发更新',
      updateSource: '更新源', srcMirror: '国内镜像', srcGithub: 'GitHub', srcNpm: '官方 npm', channel: '更新通道',
      chStable: '稳定版', chPrerelease: '预发布', manualHint: '未找到 dsh 命令，请手动执行：', copyCmd: '复制命令',
      repo: '打开仓库', error: '请求失败', refreshed: '已刷新', checking: '检查中…',
    };
    const EN = {
      section: 'Memory Palace Bridge', title: 'Memory Palace Bridge', subtitle: 'Listen to AstrBot (local/cloud) and write into the dsh-engram memory palace',
      connection: 'AstrBot connection', connected: 'Connected', disconnected: 'Disconnected', connecting: 'Connecting…',
      localDetected: 'Local AstrBot detected', localNotDetected: 'No local AstrBot (check port 6185)',
      sourceMode: 'Listen mode', modeAuto: 'Auto (local first)', modeLocal: 'Local', modeCloud: 'Cloud', modeOff: 'Off',
      wsUrl: 'WebSocket URL', wsUrlHint: 'Used when sourceMode=cloud, e.g. ws://host:6185/api/message',
      token: 'Channel token', tokenHint: 'Optional; set when the AstrBot event channel requires auth', testConnection: 'Test write', testDone: 'A test memory write was attempted',
      stats: 'Bridge stats', received: 'Received', written: 'Written', failed: 'Failed', lastAt: 'Last activity',
      recent: 'Recent messages', noRecent: 'No messages yet', empty: '(empty)', clearRecent: 'Clear',
      compat: 'Compatible plugins', compatHint: 'Detect memory-related AstrBot plugins; their memories are imported automatically once detected (incremental, toggleable), and you can also import manually',
      autoImportCompat: 'Auto-import on detection', autoTag: 'auto-import', skippedHint: 'skipped already imported',
      detected: 'Detected', supported: 'Supported',
      compatNone: 'None detected yet (install the companion plugin and load the target plugin in AstrBot)',
      notDetected: 'Not detected', memoryOverlap: 'Memory overlap', importMemories: 'Import memories', importedCount: 'Imported',
      selfBase: 'Loopback URL (companion ingest_url)', selfBaseHint: 'Written into the companion config automatically on the same machine; for a remote AstrBot use the DSH host reachable address',
      companion: 'Companion AstrBot plugin', companionHint: 'After installing in DSH, the forwarder is deployed into your local AstrBot automatically with its config; with an API Key it is also reloaded automatically. Otherwise click reload once in AstrBot.',
      companionMissing: 'Not installed', companionReady: 'Installed & configured', companionOutdated: 'Update needed', companionNotConfigured: 'ingest_url missing',
      companionNoAstrbot: 'Local AstrBot data dir not found', installCompanion: 'Install / repair companion', autoInstallCompanion: 'Auto-deploy companion on startup',
      companionNoAstrbotHint: 'Install this plugin on the AstrBot machine, or set astrbotDataDir; you can also upload companion/astrbot_plugin_memory_bridge manually in AstrBot',
      ingestHost: 'ingest listen address', ingestHostLocal: 'Loopback only 127.0.0.1', ingestHostLan: 'LAN 0.0.0.0 (token required)',
      ingestToken: 'ingest token', ingestTokenHint: 'Required for non-loopback sources; optional on the same machine',
      astrbotApiKey: 'AstrBot API Key (auto reload)', astrbotApiKeyHint: 'Create an API key with the plugin scope in AstrBot (abk_…); enables automatic reload of the companion',
      hostChangedHint: 'Listen address changed — restart DSH to apply',
      ingestActive: 'Channel active, last message', ingestWaiting: 'Waiting for messages (install the companion AstrBot plugin)',
      settings: 'Memory settings', scope: 'Scope', scopeUser: 'User palace', scopeProject: 'Project palace', scopeShared: 'Shared staging',
      kind: 'Default kind', kindFact: 'Fact', kindPreference: 'Preference', kindDecision: 'Decision', kindEpisode: 'Episode', kindSkill: 'Skill',
      minConfidence: 'Min confidence', redact: 'Redact on ingest', redactHint: 'Strip keys, phone numbers, IDs before storing',
      maxContentLen: 'Max length (chars)', engramApiBase: 'Engram API base', engramApiBaseHint: 'Blank = auto-detect; e.g. http://127.0.0.1:5320',
      save: 'Save', saved: 'Settings saved',
      update: 'Version & updates', currentVersion: 'Current', latestVersion: 'Latest', check: 'Check', checking: 'Checking…',
      apply: 'Update to', upToDate: 'Up to date', notChecked: 'Not checked', autoUpdate: 'Auto update', autoUpdateHint: 'Auto-apply when a newer version is found',
      updateSource: 'Update source', srcMirror: 'Mirror', srcGithub: 'GitHub', srcNpm: 'npm', channel: 'Channel',
      chStable: 'Stable', chPrerelease: 'Pre-release', manualHint: 'dsh command not found, run manually:', copyCmd: 'Copy command',
      repo: 'Open repo', error: 'Request failed', refreshed: 'Refreshed', checking: 'Checking…',
    };

    const C = {
      ok: 'var(--dsw-alias-state-success-primary, #22c55e)', warn: 'var(--dsw-alias-state-warn-primary, #f59e0b)',
      bad: 'var(--dsw-alias-state-error-primary, #ef4444)', muted: 'var(--dsw-alias-label-tertiary)',
      text: 'var(--dsw-alias-label-primary)', sub: 'var(--dsw-alias-label-secondary)', border: 'var(--dsw-alias-border-l2)',
      borderStrong: 'var(--dsw-alias-border-l3)', bg: 'var(--dsw-alias-bg-layer-1)', bg2: 'var(--dsw-alias-bg-layer-2)',
      brand: 'var(--dsw-alias-brand-primary)', onBrand: 'var(--dsw-alias-label-primary-foreground, #fff)',
    };
    const S = {
      root: { width: '100%', height: '100%', maxHeight: '100%', minHeight: 0, overflowY: 'auto', overflowX: 'hidden', overscrollBehavior: 'contain' },
      content: { maxWidth: 1080, margin: '0 auto', padding: '24px 28px 48px', color: C.text, fontSize: 14, lineHeight: 1.55, boxSizing: 'border-box' },
      header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' },
      title: { margin: 0, fontSize: 21, fontWeight: 650, letterSpacing: '-0.01em' },
      subtitle: { margin: '4px 0 0', color: C.sub, fontSize: 13 },
      card: { marginTop: 16, padding: 16, border: `1px solid ${C.border}`, borderRadius: 12, background: C.bg },
      sectionHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginBottom: 8 },
      sectionTitle: { fontSize: 13, fontWeight: 650, color: C.sub },
      sectionHint: { fontSize: 12, color: C.muted, marginBottom: 4 },
      chip: (tone) => ({ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '3px 10px', borderRadius: 999, fontSize: 13, fontWeight: 600, color: tone === 'ok' ? C.ok : tone === 'warn' ? C.warn : tone === 'bad' ? C.bad : C.sub, background: C.bg2, border: `1px solid ${C.border}` }),
      dot: (tone) => ({ width: 8, height: 8, borderRadius: '50%', display: 'inline-block', flex: '0 0 auto', background: tone === 'ok' ? C.ok : tone === 'warn' ? C.warn : tone === 'bad' ? C.bad : C.muted }),
      grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginTop: 12 },
      metric: { padding: '9px 11px', borderRadius: 8, background: C.bg2, border: `1px solid ${C.border}`, minWidth: 0 },
      metricLabel: { fontSize: 11.5, color: C.muted },
      metricValue: { fontSize: 15, fontWeight: 650, marginTop: 2, fontVariantNumeric: 'tabular-nums' },
      actions: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 },
      btn: (kind, disabled) => ({ appearance: 'none', border: kind === 'primary' ? '1px solid transparent' : `1px solid ${C.borderStrong}`, borderRadius: 8, padding: '7px 14px', fontSize: 13, fontWeight: 550, lineHeight: 1.35, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1, background: kind === 'primary' ? C.brand : C.bg2, color: kind === 'primary' ? C.onBrand : C.text }),
      seg: (active, disabled) => ({ appearance: 'none', border: `1px solid ${active ? C.brand : C.borderStrong}`, borderRadius: 7, padding: '5px 11px', fontSize: 12.5, fontWeight: active ? 650 : 500, background: active ? C.bg2 : 'transparent', color: active ? C.text : C.sub, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1 }),
      note: (tone) => ({ marginTop: 12, padding: '8px 10px', borderRadius: 8, fontSize: 12.5, color: tone === 'bad' ? C.bad : tone === 'ok' ? C.ok : tone === 'warn' ? C.warn : C.sub, background: C.bg2, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }),
      field: { marginTop: 12 },
      label: { display: 'block', fontSize: 12.5, fontWeight: 600, color: C.sub, marginBottom: 4 },
      input: { width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.borderStrong}`, background: C.bg2, color: C.text, fontSize: 13, fontFamily: 'inherit' },
      row: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 12, alignItems: 'center' },
      toggle: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: C.sub, cursor: 'pointer', userSelect: 'none' },
      logBox: { marginTop: 8, padding: 10, borderRadius: 8, background: C.bg2, border: `1px solid ${C.border}`, color: C.sub, fontSize: 12, lineHeight: 1.55, maxHeight: 240, overflow: 'auto' },
      msgLine: { padding: '6px 0', borderBottom: `1px dashed ${C.border}`, display: 'flex', gap: 8, alignItems: 'baseline' },
      msgSender: { fontWeight: 650, color: C.text, whiteSpace: 'nowrap', flex: '0 0 auto' },
      msgText: { color: C.sub, wordBreak: 'break-word', minWidth: 0 },
      msgTime: { fontSize: 11, color: C.muted, marginLeft: 'auto', flex: '0 0 auto', fontVariantNumeric: 'tabular-nums' },
    };

    const clock = (v) => (v ? new Date(v).toLocaleTimeString([], { hour12: false }) : '—');
    const errorText = (e) => String(e?.message || e || '').replace(/^HTTP (\d+)/, (m, code) => `HTTP ${code}`);

    function PalaceIcon({ size }) {
      const s = size || 16;
      return h('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M4.2 10.2 8.2 6.4l4 3.8' }),
        h('path', { d: 'M4.2 10.2 12.2 6.4l8 3.8' }),
        h('path', { d: 'M4.2 10.2h15.6' }),
        h('path', { d: 'M6.2 10.2v7.4M18.2 10.2v7.4' }),
        h('path', { d: 'M4.2 17.6h15.6' }),
        h('path', { d: 'M10.8 17.6v-3.1h2.4v3.1' }),
        h('path', { d: 'M3.2 21.5a4.6 4.6 0 0 1 5-4.4' }),
        h('circle', { cx: 9.4, cy: 20.6, r: 1.1, fill: 'currentColor', stroke: 'none' }));
    }

    const SCOPE_OPTS = [['user', 'scopeUser'], ['project', 'scopeProject'], ['shared', 'scopeShared']];
    const KIND_OPTS = [['fact', 'kindFact'], ['preference', 'kindPreference'], ['decision', 'kindDecision'], ['episode', 'kindEpisode'], ['skill', 'kindSkill']];
    const MODE_OPTS = [['auto', 'modeAuto'], ['local', 'modeLocal'], ['cloud', 'modeCloud'], ['off', 'modeOff']];
    const SRC_OPTS = [['mirror', 'srcMirror'], ['github', 'srcGithub'], ['npm', 'srcNpm']];
    const INGEST_HOST_OPTS = [['127.0.0.1', 'ingestHostLocal'], ['0.0.0.0', 'ingestHostLan']];

    function Page({ t }) {
      const [status, setStatus] = useState(null);
      const [error, setError] = useState(null);
      const [note, setNote] = useState(null);
      const [busy, setBusy] = useState(null);
      const [draft, setDraft] = useState(null);
      const alive = useRef(true);

      async function readResponse(response) {
        let body = null;
        try { body = await response.json(); } catch (_) {}
        if (!response.ok || !body?.ok) throw new Error(body?.error || `HTTP ${response.status}`);
        return body;
      }
      async function load(silent) {
        try {
          const body = await readResponse(await fetch(`${API}/status`, { credentials: 'same-origin', cache: 'no-store' }));
          if (alive.current) { setStatus(body.status); setError(null); if (!draft) setDraft(body.status.config); }
        } catch (err) { if (alive.current && !silent) setError(errorText(err)); }
      }
      useEffect(() => {
        alive.current = true;
        load(false);
        const timer = setInterval(() => load(true), 4000);
        return () => { alive.current = false; clearInterval(timer); };
      }, []);

      async function act(action, extra = {}) {
        if (busy) return;
        setBusy(action); setError(null); setNote(null);
        try {
          const response = await fetch(`${API}/action`, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extra }) });
          const body = await readResponse(response);
          if (alive.current) {
            if (body.status) { setStatus(body.status); if (!draft) setDraft(body.status.config); }
            setNote({ tone: 'ok', text: body.message || t('refreshed') });
          }
        } catch (err) {
          if (alive.current) setError(errorText(err));
          load(true);
        } finally { if (alive.current) setBusy(null); }
      }

      const s = status;
      const cfg = draft || s?.config || {};
      const src = s?.source || {};
      const st = s?.stats || {};
      const upd = s?.update || {};
      const recent = s?.recent || [];
      const srcTone = src.localDetected ? 'ok' : 'warn';
      const comp = s?.companion;
      let compTone = 'muted';
      let compStateKey = 'companionNoAstrbot';
      if (comp && comp.astrbotDirExists) {
        if (!comp.installed) { compTone = 'warn'; compStateKey = 'companionMissing'; }
        else if (!comp.upToDate) { compTone = 'warn'; compStateKey = 'companionOutdated'; }
        else if (!comp.configured) { compTone = 'warn'; compStateKey = 'companionNotConfigured'; }
        else { compTone = 'ok'; compStateKey = 'companionReady'; }
      }

      function segRow(opts, value, setKey) {
        return opts.map(([val, labelKey]) => h('button', { key: val, type: 'button', disabled: Boolean(busy), style: S.seg(value === val, Boolean(busy)), onClick: () => { setDraft({ ...cfg, [setKey]: val }); } }, t(labelKey)));
      }

      function set(key, value) { setDraft({ ...cfg, [key]: value }); }

      return h('div', { style: S.root },
        h('div', { style: S.content },
          h('div', { style: S.header },
            h('div', { style: { minWidth: 0 } }, h('h2', { style: S.title }, t('title')), h('p', { style: S.subtitle }, t('subtitle'))),
            h('span', { style: S.chip(srcTone) }, h('span', { style: S.dot(srcTone) }), src.localDetected ? t('localDetected') : t('localNotDetected'))),
          // ── 连接 ──
          h('div', { style: S.card },
            h('div', { style: S.sectionHead }, h('span', { style: S.sectionTitle }, t('connection')),
              h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.sub } },
                h('span', { style: S.dot(src.localDetected ? 'ok' : 'warn') }),
                src.localDetected ? t('localDetected') : t('localNotDetected'))),
            h('div', { style: { marginTop: 8, fontSize: 12.5, color: C.sub, display: 'flex', alignItems: 'center', gap: 7 } },
              h('span', { style: S.dot(src.lastIngestAt ? 'ok' : 'muted') }),
              src.lastIngestAt ? `${t('ingestActive')} ${clock(src.lastIngestAt)}` : t('ingestWaiting')),
            // ── 配套 AstrBot 插件（自动投放）──
            h('div', { style: { marginTop: 10, padding: '10px 12px', borderRadius: 9, background: C.bg2, border: `1px solid ${C.border}` } },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                h('span', { style: S.dot(compTone) }),
                h('span', { style: { fontWeight: 600, fontSize: 13, color: C.text } }, t('companion')),
                h('span', { style: { fontSize: 12, color: compTone === 'ok' ? C.ok : compTone === 'warn' ? C.warn : C.muted } }, t(compStateKey)),
                (comp && comp.sourceAvailable) ? h('button', { type: 'button', disabled: Boolean(busy) || !comp.astrbotDirExists, title: comp.astrbotDirExists ? '' : t('companionNoAstrbotHint'), style: { ...S.btn('secondary', Boolean(busy) || !comp.astrbotDirExists), marginLeft: 'auto', padding: '4px 10px', fontSize: 12 }, onClick: () => act('installCompanion') }, t('installCompanion')) : null),
              h('div', { style: { marginTop: 4, fontSize: 12, color: C.muted, lineHeight: 1.55 } }, (comp && !comp.astrbotDirExists) ? t('companionNoAstrbotHint') : t('companionHint')),
              (comp && comp.last && comp.last.message) ? h('div', { style: { marginTop: 4, fontSize: 12, color: C.sub, lineHeight: 1.55, wordBreak: 'break-word' } }, comp.last.message) : null,
              h('label', { style: { ...S.toggle, marginTop: 6 } },
                h('input', { type: 'checkbox', checked: cfg.autoInstallCompanion !== false, onChange: (e) => set('autoInstallCompanion', e.target.checked), style: { accentColor: C.brand, width: 16, height: 16 } }),
                h('span', { style: { fontWeight: 550, color: C.text } }, t('autoInstallCompanion')))),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('ingestHost')),
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, segRow(INGEST_HOST_OPTS, cfg.ingestHost || '127.0.0.1', 'ingestHost')),
              s?.hostChanged ? h('div', { style: { marginTop: 6, fontSize: 12, color: C.warn } }, t('hostChangedHint')) : null),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('ingestToken') + ' · ' + t('ingestTokenHint')),
              h('input', { style: S.input, type: 'password', value: cfg.ingestToken || '', placeholder: '（可选，同机部署不用填）', onChange: (e) => set('ingestToken', e.target.value) })),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('astrbotApiKey') + ' · ' + t('astrbotApiKeyHint')),
              h('input', { style: S.input, type: 'password', value: cfg.astrbotApiKey || '', placeholder: 'abk_…', onChange: (e) => set('astrbotApiKey', e.target.value) })),
            s?.selfBase ? h('div', { style: S.field },
              h('label', { style: S.label }, t('selfBase') + ' · ' + t('selfBaseHint')),
              h('input', { style: S.input, readOnly: true, value: `http://${s.selfBase}` })) : null,
            h('div', { style: S.actions },
              h('button', { type: 'button', disabled: Boolean(busy), style: S.btn('secondary', Boolean(busy)), onClick: () => act('ingestTest') }, t('testConnection')),
              h('button', { type: 'button', disabled: Boolean(busy), style: S.btn('primary', Boolean(busy)), onClick: () => act('setConfig', { config: cfg }) }, t('save'))),
            note ? h('div', { style: S.note(note.tone) }, note.text) : null,
            error ? h('div', { style: S.note('bad') }, error) : null),
          // ── 统计 ──
          h('div', { style: S.card },
            h('div', { style: S.sectionHead }, h('span', { style: S.sectionTitle }, t('stats')), h('span', { style: { fontSize: 12, color: C.muted } }, `${t('lastAt')} ${clock(st.lastAt)}`)),
            h('div', { style: S.grid },
              h('div', { style: S.metric }, h('div', { style: S.metricLabel }, t('received')), h('div', { style: S.metricValue }, String(st.received ?? 0))),
              h('div', { style: S.metric }, h('div', { style: S.metricLabel }, t('written')), h('div', { style: S.metricValue, color: C.ok }, String(st.written ?? 0))),
              h('div', { style: S.metric }, h('div', { style: S.metricLabel }, t('failed')), h('div', { style: S.metricValue, color: (st.failed || 0) > 0 ? C.bad : C.text }, String(st.failed ?? 0)))),
            s?.sink?.error ? h('div', { style: S.note('bad') }, `dsh-engram：${s.sink.error}`) : null),
          // ── 最近消息 ──
          h('div', { style: S.card },
            h('div', { style: S.sectionHead }, h('span', { style: S.sectionTitle }, t('recent')),
              recent.length ? h('button', { type: 'button', disabled: Boolean(busy), style: S.btn('secondary', Boolean(busy)), onClick: () => act('clearRecent') }, t('clearRecent')) : null),
            recent.length
              ? h('div', { style: S.logBox }, recent.map((m, i) => h('div', { key: i, style: S.msgLine },
                h('span', { style: S.msgSender }, m.sender || '—'),
                h('span', { style: S.msgText }, m.text || t('empty')),
                h('span', { style: S.msgTime }, clock(m.at)))))
              : h('div', { style: S.note('info') }, t('noRecent'))),
          // ── 兼容插件（检测到自动导入 + 手动补导）──
          h('div', { style: S.card },
            h('div', { style: S.sectionHead },
              h('span', { style: S.sectionTitle }, t('compat')),
              h('label', { style: S.toggle, title: t('compatHint') },
                h('input', { type: 'checkbox', checked: cfg.autoImportCompat !== false, onChange: (e) => { const v = e.target.checked; set('autoImportCompat', v); act('setConfig', { config: { ...cfg, autoImportCompat: v } }); }, style: { accentColor: C.brand, width: 16, height: 16 } }),
                h('span', { style: { fontWeight: 550, color: C.text } }, t('autoImportCompat')))),
            h('div', { style: S.sectionHint }, t('compatHint')),
            ((s?.compatRegistry && s.compatRegistry.length)
              ? s.compatRegistry.map((r, i) => {
                  const hit = (s.compat || []).find((c) => c.id === r.id);
                  const imp = (s.compatImports || {})[r.id];
                  return h('div', { key: i, style: { padding: '9px 0', borderTop: i === 0 ? 'none' : `1px dashed ${C.border}` } },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                      h('span', { style: S.dot(hit ? 'ok' : 'muted') }),
                      h('span', { style: { fontWeight: 600, color: C.text, fontSize: 13 } }, r.name),
                      h('span', { style: { fontSize: 12, color: hit ? C.ok : C.muted } }, hit ? t('detected') : t('notDetected')),
                      r.repo ? h('a', { href: r.repo, target: '_blank', rel: 'noopener noreferrer', style: { fontSize: 12, color: C.brand, textDecoration: 'none' } }, '↗') : null,
                      (hit && r.importable) ? h('button', { type: 'button', disabled: Boolean(busy), style: { ...S.btn('primary', Boolean(busy)), marginLeft: 'auto', padding: '4px 10px', fontSize: 12 }, onClick: () => act('compatImport', { pluginId: r.id }) }, t('importMemories')) : null),
                    r.memoryOverlap ? h('div', { style: { marginTop: 4, fontSize: 12, color: C.muted, lineHeight: 1.5 } }, `${t('memoryOverlap')}：${r.memoryOverlap}`) : null,
                    imp ? h('div', { style: { marginTop: 4, fontSize: 12, color: C.sub } }, `${t('importedCount')} ${imp.imported} 条（共 ${imp.total || 0} 条${imp.failed ? `，失败 ${imp.failed}` : ''}${imp.skipped ? `，${t('skippedHint')} ${imp.skipped}` : ''}）· ${imp.auto ? `${t('autoTag')} · ` : ''}${clock(imp.at)}`) : null);
                })
              : h('div', { style: S.note('info') }, t('compatNone')))),
          // ── 记忆设置 ──
          h('div', { style: S.card },
            h('div', { style: S.sectionHead }, h('span', { style: S.sectionTitle }, t('settings'))),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('scope')),
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, segRow(SCOPE_OPTS, cfg.scope || 'project', 'scope'))),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('kind')),
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, segRow(KIND_OPTS, cfg.defaultKind || 'episode', 'defaultKind'))),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('minConfidence')),
              h('input', { style: S.input, type: 'number', min: 0, max: 1, step: 0.05, value: cfg.minConfidence ?? 0.3, onChange: (e) => set('minConfidence', parseFloat(e.target.value) || 0) })),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('maxContentLen')),
              h('input', { style: S.input, type: 'number', min: 1, step: 100, value: cfg.maxContentLen ?? 2000, onChange: (e) => set('maxContentLen', parseInt(e.target.value, 10) || 2000) })),
            h('div', { style: S.field },
              h('label', { style: S.toggle, title: t('redactHint') },
                h('input', { type: 'checkbox', checked: Boolean(cfg.redact), onChange: (e) => set('redact', e.target.checked), style: { accentColor: C.brand, width: 16, height: 16 } }),
                h('span', { style: { fontWeight: 550, color: C.text } }, t('redact')))),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('engramApiBase') + ' · ' + t('engramApiBaseHint')),
              h('input', { style: S.input, value: cfg.engramApiBase || '', placeholder: 'http://127.0.0.1:5320', onChange: (e) => set('engramApiBase', e.target.value) })),
            h('div', { style: S.actions },
              h('button', { type: 'button', disabled: Boolean(busy), style: S.btn('primary', Boolean(busy)), onClick: () => act('setConfig', { config: cfg }) }, t('save')))),
          // ── 版本更新 ──
          h('div', { style: S.card },
            h('div', { style: S.sectionHead }, h('span', { style: S.sectionTitle }, t('update')),
              upd.checkedAt ? h('span', { style: { fontSize: 12, color: C.muted } }, clock(upd.checkedAt)) : h('span', { style: { fontSize: 12, color: C.muted } }, t('notChecked'))),
            h('div', { style: S.grid },
              h('div', { style: S.metric }, h('div', { style: S.metricLabel }, t('currentVersion')), h('div', { style: S.metricValue }, `v${s?.version || '—'}`)),
              h('div', { style: S.metric }, h('div', { style: S.metricLabel }, t('latestVersion')),
                h('div', { style: S.metricValue }, upd.latestTag || '—', upd.available ? h('span', { style: { marginLeft: 8, fontSize: 12, fontWeight: 600, color: C.warn } }, t('apply')) : null))),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('updateSource')),
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, segRow(SRC_OPTS, cfg.updateSource || 'mirror', 'updateSource'))),
            h('div', { style: S.field },
              h('label', { style: S.label }, t('channel')),
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
                h('button', { type: 'button', disabled: Boolean(busy), style: S.seg((cfg.updateChannel || 'stable') === 'stable', Boolean(busy)), onClick: () => set('updateChannel', 'stable') }, t('chStable')),
                h('button', { type: 'button', disabled: Boolean(busy), style: S.seg(cfg.updateChannel === 'prerelease', Boolean(busy)), onClick: () => set('updateChannel', 'prerelease') }, t('chPrerelease')))),
            h('div', { style: S.field },
              h('label', { style: S.toggle, title: t('autoUpdateHint') },
                h('input', { type: 'checkbox', checked: Boolean(cfg.autoUpdate), onChange: (e) => set('autoUpdate', e.target.checked), style: { accentColor: C.brand, width: 16, height: 16 } }),
                h('span', { style: { fontWeight: 550, color: C.text } }, t('autoUpdate')))),
            h('div', { style: S.actions },
              h('button', { type: 'button', disabled: Boolean(busy), style: S.btn('secondary', Boolean(busy)), onClick: () => act('setConfig', { config: cfg }).then(() => act('checkUpdate')) }, upd.checking ? t('checking') : t('check')),
              upd.available ? h('button', { type: 'button', disabled: Boolean(busy), style: S.btn('primary', Boolean(busy)), onClick: () => act('applyUpdate') }, `${t('apply')} ${upd.latestTag}`) : null,
              h('a', { href: 'https://github.com/KanzakiD/DSH-Astrbot-MemoryBridge', target: '_blank', rel: 'noopener noreferrer', style: { ...S.btn('secondary', false), textDecoration: 'none', display: 'inline-flex', alignItems: 'center' } }, t('repo'))),
            upd.error ? h('div', { style: S.note('bad') }, upd.error) : null,
            upd.notes && !upd.error ? h('div', { style: S.note('info') }, upd.notes) : null,
            upd.manual ? h('div', { style: S.note('warn') },
              h('div', { fontWeight: 600 }, t('manualHint')),
              h('code', { style: { display: 'inline-block', marginTop: 6, padding: '4px 8px', borderRadius: 6, background: C.bg2, border: `1px solid ${C.border}`, fontFamily: 'ui-monospace, monospace', fontSize: 12 } }, upd.command || '')) : null)
        ));
    }

    function apply(ctx) {
      const t = ctx.locale.bind(NS);
      const slots = ctx.get('slots') || ctx.slots;
      ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'dsh-astrbot-memorybridge: locale');
      slots.inject('main', () => slots.register({ name: 'main', key: PANEL_ID, inject: () => ({ t }) }, Page));
      slots.inject('sidebar.panellist', () => slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 40, label: () => t('section') }, PalaceIcon));
    }
    return { name: 'dsh-astrbot-memorybridge', inject: ['slots', 'locale'], apply };
  },
});
