import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const PACKAGE_NAME = 'dsh-astrbot-memorybridge';
export const REPO = 'KanzakiD/DSH-Astrbot-MemoryBridge';
export const REPO_URL = `https://github.com/${REPO}`;

const REGISTRIES = {
  mirror: 'https://registry.npmmirror.com',
  npm: 'https://registry.npmjs.org',
};

function cmpSemver(a, b) {
  const pa = String(a).replace(/^v/, '').split(/[-+.]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split(/[-+.]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

function isPrerelease(v) {
  return /[-+](alpha|beta|rc|pre|dev|nightly)/i.test(String(v));
}

/**
 * 版本更新检测（多源）：
 * - mirror：国内镜像 registry.npmmirror.com（默认）
 * - npm：官方 registry.npmjs.org
 * - github：GitHub Release
 * stable 通道取 latest；prerelease 通道取最高版本号（含预发布）。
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
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async _registryLatest() {
    const registry = REGISTRIES[this.info.source] || REGISTRIES.mirror;
    const channel = this.info.channel;
    if (channel === 'stable') {
      const manifest = await this._fetch(`${registry}/${PACKAGE_NAME}/latest`);
      return { version: manifest?.version || null };
    }
    const packument = await this._fetch(`${registry}/${PACKAGE_NAME}`);
    const versions = Object.keys(packument?.versions || {});
    if (!versions.length) return { version: null };
    versions.sort((a, b) => cmpSemver(b, a));
    return { version: versions[0] };
  }

  async _githubLatest() {
    const channel = this.info.channel;
    const url = channel === 'stable'
      ? `https://api.github.com/repos/${REPO}/releases/latest`
      : `https://api.github.com/repos/${REPO}/releases?per_page=5`;
    const data = await this._fetch(url);
    if (Array.isArray(data)) {
      const tags = data.map((r) => String(r?.tag_name || '')).filter((t) => /^v?\d+\.\d+\.\d+/.test(t));
      tags.sort((a, b) => cmpSemver(b, a));
      return { version: tags[0] ? tags[0].replace(/^v/, '') : null };
    }
    const tag = String(data?.tag_name || '').replace(/^v/, '');
    return { version: /^\d+\.\d+\.\d+/.test(tag) ? tag : null };
  }

  async _check() {
    this.info.checking = true;
    this.info.error = null;
    try {
      const { version } = this.info.source === 'github' ? await this._githubLatest() : await this._registryLatest();
      this.info.latestVersion = version;
      this.info.latestTag = version ? `v${version}` : '';
      if (version && this.currentVersion) {
        this.info.available = cmpSemver(version, this.currentVersion) > 0;
      } else {
        this.info.available = false;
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

  /** 定位 dsh CLI（用于手动/自动更新）。找不到返回 null。 */
  async findDsh() {
    const candidates = ['dsh', 'dsh.cmd', 'dsh.exe'];
    for (const c of candidates) {
      try {
        await execFileAsync(c, ['--version'], { timeout: 5000, windowsHide: true });
        return c;
      } catch (_) { /* 未命中继续 */ }
    }
    return null;
  }

  async updateCommand() {
    const tag = this.info.latestTag || this.info.latestVersion;
    return `dsh plugin add ${PACKAGE_NAME}@${tag || 'latest'}`;
  }
}
