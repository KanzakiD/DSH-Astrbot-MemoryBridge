import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const PACKAGE_NAME = 'dsh-astrbot-memorybridge';
export const REPO = 'KanzakiD/DSH-Astrbot-MemoryBridge';
export const REPO_URL = `https://github.com/${REPO}`;

const REGISTRIES = {
  mirror: 'https://registry.npmmirror.com',
  npm: 'https://registry.npmjs.org',
};

export function cmpSemver(a, b) {
  const pa = String(a).replace(/^v/, '').split(/[-+.]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split(/[-+.]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

/**
 * 版本更新检测（多源，含回退）：
 * - mirror：国内镜像 registry.npmmirror.com（默认）
 * - npm：官方 registry.npmjs.org
 * - github：GitHub Release
 * stable 通道取 latest；prerelease 通道取最高版本号（含预发布）。
 * 所选源 404（包未发布）时回退 GitHub，仍无则给出「尚未发版」提示，不报 HTTP 错误。
 */
export class Updater {
  constructor({ config, log, currentVersion }) {
    this.config = config;
    this.log = log || (() => {});
    this.currentVersion = currentVersion || '';
    this.pending = null;
    this.info = {
      checking: false, currentVersion: this.currentVersion, latestVersion: null, latestTag: '',
      available: false, source: config.updateSource || 'mirror', channel: config.updateChannel || 'stable',
      checkedAt: null, error: null, notes: '', repoUrl: REPO_URL,
    };
  }

  snapshot() {
    return { ...this.info };
  }

  async _fetch(url, timeout = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': `${PACKAGE_NAME}-updater` }, signal: controller.signal });
      return { status: res.status, ok: res.ok, json: await res.json() };
    } finally {
      clearTimeout(timer);
    }
  }

  async _trySource(source) {
    if (source === 'github') return this._githubLatest();
    const registry = REGISTRIES[source] || REGISTRIES.mirror;
    if (this.info.channel === 'stable') {
      const r = await this._fetch(`${registry}/${PACKAGE_NAME}/latest`);
      if (r.status === 404) return { version: null };
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return { version: r.json?.version || null };
    }
    const r = await this._fetch(`${registry}/${PACKAGE_NAME}`);
    if (r.status === 404) return { version: null };
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const versions = Object.keys(r.json?.versions || {});
    if (!versions.length) return { version: null };
    versions.sort((a, b) => cmpSemver(b, a));
    return { version: versions[0] };
  }

  async _githubLatest() {
    const url = this.info.channel === 'stable'
      ? `https://api.github.com/repos/${REPO}/releases/latest`
      : `https://api.github.com/repos/${REPO}/releases?per_page=5`;
    const r = await this._fetch(url);
    if (r.status === 404) return { version: null };
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (Array.isArray(r.json)) {
      const tags = r.json.map((x) => String(x?.tag_name || '')).filter((t) => /^v?\d+\.\d+\.\d+/.test(t));
      tags.sort((a, b) => cmpSemver(b, a));
      return { version: tags[0] ? tags[0].replace(/^v/, '') : null };
    }
    const tag = String(r.json?.tag_name || '').replace(/^v/, '');
    return { version: /^\d+\.\d+\.\d+/.test(tag) ? tag : null };
  }

  async _check() {
    this.info.checking = true;
    this.info.error = null;
    this.info.notes = '';
    try {
      let result = { version: null };
      try {
        result = await this._trySource(this.info.source);
      } catch (e) {
        this.log(`[updater] 源 ${this.info.source} 失败：${e?.message || e}，回退 GitHub`);
      }
      if (!result.version && this.info.source !== 'github') {
        try {
          result = await this._trySource('github');
          if (result.version) this.info.notes = '所选源暂不可用，已回退 GitHub';
        } catch (_) { /* 忽略 */ }
      }
      if (result.version) {
        this.info.latestVersion = result.version;
        this.info.latestTag = `v${result.version}`;
        this.info.available = this.currentVersion ? cmpSemver(result.version, this.currentVersion) > 0 : false;
      } else {
        this.info.latestVersion = null;
        this.info.latestTag = '';
        this.info.available = false;
        this.info.notes = '尚未发版（发布 npm 包或创建 GitHub Release 后可用）';
      }
      this.info.checkedAt = new Date().toISOString();
    } catch (error) {
      this.info.error = String(error?.message || error);
      this.info.checkedAt = new Date().toISOString();
    } finally {
      this.info.checking = false;
    }
    return this.snapshot();
  }

  check() {
    if (!this.pending) this.pending = this._check().finally(() => { this.pending = null; });
    return this.pending;
  }

  /** DSH CLI 候选路径：环境变量 → PATH → DSH 桌面应用自带的 runtime/cli/bin/dsh(.cmd) → Windows 常见安装位置。 */
  _dshCandidates() {
    const list = [];
    if (process.env.DSH_CLI) list.push(process.env.DSH_CLI);
    const ext = process.platform === 'win32' ? ['.cmd', '.exe', ''] : [''];
    for (const name of ['dsh', 'dsh.cmd', 'dsh.exe']) list.push(name);
    try {
      const exe = process.execPath;
      if (exe) {
        const dir = dirname(exe);
        for (const e of ext) {
          // Electron 主程序：<安装目录>/resources/runtime/cli/bin/dsh.cmd
          list.push(join(dir, 'resources', 'runtime', 'cli', 'bin', `dsh${e}`));
          // runtime 的 node：<resources>/runtime/bin/node(.exe) → ../cli/bin/dsh.cmd
          list.push(join(dir, '..', 'cli', 'bin', `dsh${e}`));
          list.push(join(dir, '..', '..', 'cli', 'bin', `dsh${e}`));
        }
      }
      if (process.resourcesPath) {
        for (const e of ext) list.push(join(process.resourcesPath, 'runtime', 'cli', 'bin', `dsh${e}`));
      }
      if (process.platform === 'win32') {
        const local = process.env.LOCALAPPDATA;
        if (local) {
          for (const e of ext) list.push(join(local, 'Programs', 'DeepSeek Harness', 'resources', 'runtime', 'cli', 'bin', `dsh${e}`));
        }
        for (const pf of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) {
          if (!pf) continue;
          for (const e of ext) list.push(join(pf, 'DeepSeek Harness', 'resources', 'runtime', 'cli', 'bin', `dsh${e}`));
        }
      }
    } catch (_) { /* ignore */ }
    return [...new Set(list.filter(Boolean))];
  }

  async findDsh() {
    for (const c of this._dshCandidates()) {
      // 已知绝对路径先确认存在（避免把不存在的路径交给 shell 白等）
      const isPath = /[\\/]/.test(c);
      if (isPath && !existsSync(c)) continue;
      try {
        await execFileAsync(c, ['--version'], {
          timeout: 8000,
          windowsHide: true,
          // Windows 下 .cmd/.bat 需要经 shell 才能执行（Node 22 直接 execFile 会报 EINVAL）
          shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(c) ? true : undefined,
        });
        return c;
      } catch (_) { /* 未命中继续 */ }
    }
    return null;
  }

  /** 执行 dsh CLI（自动处理 Windows .cmd 的 shell 包装）。 */
  async runDsh(dshPath, args, timeout = 300000) {
    const useShell = process.platform === 'win32';
    const { stdout, stderr } = await execFileAsync(dshPath, args, { timeout, windowsHide: true, shell: useShell || undefined });
    return { stdout: String(stdout || ''), stderr: String(stderr || '') };
  }

  async updateCommand() {
    const tag = this.info.latestTag || `v${this.info.latestVersion || ''}`;
    return `dsh plugin add github:${REPO}#${tag}`;
  }
}
