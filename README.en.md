<div align="center">

<img src="icon-256.svg" width="160" alt="DSH-Astrbot-MemoryBridge · Memory Palace Bridge">

# DSH-Astrbot-MemoryBridge · Memory Palace Bridge

<p align="center"><b>Pipe AstrBot's message stream into DeepSeek Harness's memory palace.</b><br>
Listen to AstrBot (local / cloud) in real time, convert messages into memory entries and write them into the <a href="https://github.com/kenz1117/dsh-engram">dsh-engram</a> memory palace — with a sidebar panel and version-update detection built in.</p>

<p align="center">
  <a href="https://github.com/KanzakiD/DSH-Astrbot-MemoryBridge"><img alt="GitHub last commit" src="https://img.shields.io/github/last-commit/KanzakiD/DSH-Astrbot-MemoryBridge"></a>
  <a href="LICENSE"><img alt="GitHub license" src="https://img.shields.io/github/license/KanzakiD/DSH-Astrbot-MemoryBridge"></a>
  <a href="https://github.com/KanzakiD/DSH-Astrbot-MemoryBridge/issues"><img alt="GitHub issues" src="https://img.shields.io/github/issues/KanzakiD/DSH-Astrbot-MemoryBridge"></a>
  <a href="https://awesome-dsh-plugin.com"><img alt="Awesome DSH Plugin" src="https://awesome-dsh-plugin.com/badge.svg"></a>
</p>

[中文](README.md) | English

</div>

> [!NOTE]
> This project is a third-party community plugin for DeepSeek Harness (DSH) and AstrBot. It is not part of the official DSH, AstrBot, or dsh-engram projects, nor is it sponsored, endorsed, or maintained by them.

## Features

- **Listen to AstrBot**: the companion forwarder captures message events inside AstrBot and pushes them to the bridge (local or cloud); on startup it **probes the local instance first** (`127.0.0.1:6185`) and defaults to local when found.
- **Auto-configure the AstrBot side**: once a local AstrBot is detected, the companion forwarder is deployed into the AstrBot plugins directory with `ingest_url` written for you; if an AstrBot API Key (with the `plugin` scope) is set, the plugin is also reloaded automatically via OpenAPI — **install and go, no manual copying or config editing**.
- **Write to the memory palace**: converts messages into memory entries and stores them in-process through dsh-engram's `engram_save` tool (no HTTP auth needed), supporting `user` / `project` / `shared` scopes and five kinds.
- **Cross-machine support**: set `ingestHost` to `0.0.0.0` and configure `ingestToken` so a cloud/LAN AstrBot's companion can push with a token.
- **Compat detection & auto import**: detects memory-related AstrBot plugins (Self Learning and Bilibili AI Bot supported today) and **imports their memories automatically once detected** (incremental de-duplication, toggleable), with manual import available too — see [Compatibility](#compatibility).
- **Sidebar panel**: mounted on the DSH left sidebar (`sidebar.panellist` slot) showing connection status, companion status, live message stream, bridge stats, settings and updates.
- **Version-update detection**: defaults to the China mirror (`registry.npmmirror.com`), switchable to the official npm registry or GitHub Releases; supports manual and auto update.
- **Redaction on ingest**: strips common secrets, phone numbers, ID numbers before storing.
- **Zero external services**: pure loopback writes, no extra database or cloud service.

## Requirements

| Item | Requirement |
| --- | --- |
| DeepSeek Harness | `0.3.0-rc.x` or later recommended |
| dsh-engram | installed (this plugin writes into its memory palace) |
| AstrBot | 4.x (the companion forwarder is auto-deployed by this plugin) |
| Node.js | 22+ (built-in `fetch` / `node:sqlite`, no native deps) |

## Quick start

### Install the bridge (DSH plugin)

Install from the GitHub source (currently available):

```sh
dsh plugin add github:KanzakiD/DSH-Astrbot-MemoryBridge
```

> Once the npm package (`dsh-astrbot-memorybridge`) is published, `dsh plugin add dsh-astrbot-memorybridge` or the plugin market will work as well; see [Listing](#listing).

After installation, confirm the "Memory Palace Bridge" sidebar entry appears in the plugin center.

### AstrBot side: automatic by default

Right after installing in DSH, the plugin performs these steps on startup (the "Connection" card shows status and result):

1. Probes the local AstrBot (`127.0.0.1:6185`) and its data directory (default `~/.astrbot/data`);
2. Deploys the companion forwarder to `<data>/plugins/astrbot_plugin_memory_bridge/` and writes `<data>/config/astrbot_plugin_memory_bridge_config.json` (`ingest_url` points to `http://127.0.0.1:5320`);
3. If `astrbotApiKey` is set (an `abk_…` key created in AstrBot with the `plugin` scope), it calls `POST /api/v1/plugins/reload` to reload the companion automatically;
4. Without a key, only one manual step remains: click "Reload" once in the AstrBot plugin manager (or restart AstrBot).

You can also click "Install / repair companion" in the panel to trigger deployment manually (syncs config and tries to reload). Set `autoInstallCompanion` to `false` to disable auto-deployment.

**Remote / cloud AstrBot**: in the DSH panel set `ingestHost` to "LAN 0.0.0.0", fill in an `ingestToken`, save and restart DSH; then, in the companion's AstrBot config, set `ingest_url` to the DSH machine's reachable address (e.g. `http://192.168.1.10:5320`) and `ingest_token` to the same token.

**Manual install (fallback)**: drop `companion/astrbot_plugin_memory_bridge` into AstrBot's `data/plugins` directory, then reload plugins in the AstrBot WebUI.

## Configuration

Everything is editable from the panel ("Connection" / "Memory settings" / "Updates"), saved instantly and persisted to the data directory.

| Key | Default | Meaning |
| --- | --- | --- |
| `sourceMode` | `auto` | Listen mode: `auto` (local first) / `local` / `cloud` / `off` |
| `astrbotWsUrl` | empty | Reserved (unused in the current version; messages are pushed by the companion via `ingest`) |
| `astrbotToken` | empty | Token for the AstrBot event channel (optional) |
| `astrbotHttpBase` | empty | AstrBot OpenAPI base, for probing/status (auto-derived when empty) |
| `autoDetectLocal` | `true` | Probe `127.0.0.1:6185` on startup |
| `astrbotDataDir` | empty | AstrBot data dir (default `~/.astrbot/data`), used to read compatible plugin databases |
| `ingestPort` | `5320` | Standalone ingest port (where the companion AstrBot plugin connects) |
| `ingestHost` | `127.0.0.1` | ingest listen address: `127.0.0.1` loopback only / `0.0.0.0` LAN (non-loopback sources need a token) |
| `ingestToken` | empty | ingest access token; required for cross-machine use, auto-synced into the companion config |
| `autoInstallCompanion` | `true` | Auto-deploy and configure the companion into the local AstrBot on startup |
| `astrbotApiKey` | empty | AstrBot OpenAPI key (`abk_`, `plugin` scope) used to reload the companion automatically |
| `autoImportCompat` | `true` | Auto-import memories of detected importable plugins (incremental de-dup; `false` = manual only) |
| `scope` | `user` | Memory scope: `user` (personal palace) / `project` / `shared` |
| `defaultKind` | `episode` | Default kind: `fact` / `preference` / `decision` / `episode` / `skill` |
| `minConfidence` | `0.3` | Confidence floor; below this nothing is stored |
| `redact` | `true` | Redact on ingest |
| `maxContentLen` | `2000` | Max length of a single memory body |
| `engramApiBase` | empty | dsh-engram loopback API base (auto-detected when empty) |
| `updateChannel` | `stable` | Update channel: `stable` / `prerelease` |
| `updateSource` | `mirror` | Update source: `mirror` / `github` / `npm` |
| `autoUpdate` | `false` | Auto-apply when a newer version is found |
| `checkIntervalMs` | `21600000` | Periodic check interval (default 6 hours) |

## Data flow

```
AstrBot (with companion forwarder) ──POST /api/memorybridge/ingest──▶ bridge ──convert·redact·scope──▶ dsh-engram
                                  (standalone loopback 127.0.0.1:5320)       (in-process engram_save tool)
```

- **Source layer** (`lib/astrbot-source.js`): local AstrBot probing (local-first) + ingest activity tracking; `POST /api/memorybridge/ingest` is the unified ingest entry (reached by the companion via a standalone loopback server, no DSH auth), and the extension point for future AstrBot community plugins / other message sources.
- **Bridge layer** (`lib/bridge.js`): message → memory conversion, redaction, scope / kind routing, stats.
- **Sink layer** (`lib/sink.js`): invokes dsh-engram's `engram_save` tool in-process (no HTTP auth; the tool redacts internally).

## Compatibility

### Supported plugins

| Plugin | Status | Import source |
| --- | --- | --- |
| **Self Learning**<br>[NickCharlie/astrbot_plugin_self_learning](https://github.com/NickCharlie/astrbot_plugin_self_learning) | ✅ detection + auto/manual import | `memories` table in `messages.db` |
| **Bilibili AI Bot (bilibili_ai_bot)**<br>[chenluQwQ/astrbot_plugin_bilibili_ai_bot](https://github.com/chenluQwQ/astrbot_plugin_bilibili_ai_bot) | ✅ detection + auto/manual import | `memories` table in `bilibot.sqlite3` + `permanent_memory.json` (`memory.json` fallback) |
| **LivingMemory**<br>[lxfight-s-Astrbot-Plugins/astrbot_plugin_livingmemory](https://github.com/lxfight-s-Astrbot-Plugins/astrbot_plugin_livingmemory) | ✅ detection + auto/manual import | `documents` table (`text` + `metadata`) in `livingmemory.db` |

### How it works

The companion AstrBot forwarder (or the bridge's own directory scan) detects memory-related plugins and by default **imports their memories automatically**:

- `autoImportCompat: true`: import on detection, **incrementally de-duplicated** by source ID (only new items; once per plugin per session)
- the "Compatible plugins" card shows detection and import results; you can also click "Import memories" to top up manually (already-imported items are skipped)
- all imports are **read-only** against the original database

### Memory-overlap notes

**Self Learning**

- ⚠️ Possible overlap: its `memories` share the same source (the same conversations) as memories written by the bridge from the AstrBot message stream.
- dsh-engram merges near-duplicates and defers contradictions for adjudication — import as needed.

**Bilibili AI Bot (bilibili_ai_bot)**

- ⚠️ Possible overlap: watched videos, chats and user-profile summaries share the same source as memories written from the message stream.
- Field mapping: `chat / video / dynamic / bangumi / live` → `episode`; `user_summary / self` → `fact`; `importance` 1-10 normalised to 0-1.
- Skipped: `privacy=1` (marked "sensitive, never leaves the plugin"), expired items, very short texts.

**LivingMemory**

- ⚠️ Possible overlap: its `documents` (long-term memories summarised from conversations) share the same source as memories written from the message stream.
- Imports only `status=active` documents, skipping archived and superseded (`superseded_by`) items; the `memory_atoms` atom table is a finer breakdown of the same memories and is not imported again.
- Field mapping: `memory_type` → `fact / preference / decision / skill / episode` (inferred from `atom_types` when absent, default `episode`); `importance` is already 0-1 and used as-is.

**Do memories overlap or conflict?** There is no hard conflict/overwrite: dsh-engram writes with four dispositions `accept` / `merge` (near-duplicate → reinforce) / `defer` (suspected contradiction → edge, awaits adjudication) / `drop`. Same-source conversations may still leave near-duplicates, so import is **incremental and toggleable**: by default new items are imported on detection, or turn off `autoImportCompat` to import manually on demand.

> [!IMPORTANT]
> Maintenance rule: every new compatible plugin, or every functional addition, must update:
> 1. `COMPAT_REGISTRY` in `lib/compat.js` and in `companion/astrbot_plugin_memory_bridge/main.py`;
> 2. **every new compatible plugin must state whether its memories overlap** (`memoryOverlap` field + the "Memory-overlap notes" subsection above);
> 3. **every compatible plugin must support auto-import + manual top-up** (`importable` + a read-only reader returning `sourceId` for incremental dedup + the panel import button);
> 4. the "Supported plugins" and "Memory-overlap notes" sections in this README (and `README.md`);
> 5. the matching entry in `CHANGELOG.md`.

## Version updates

- Detection defaults to the China mirror `registry.npmmirror.com` (faster in China), switchable to GitHub Releases or the official npm registry.
- The panel prompts when a new version is found; you can update manually or enable auto update.
- Updates locate DSH's bundled CLI automatically (`resources/runtime/cli/bin/dsh`), install via `github:KanzakiD/DSH-Astrbot-MemoryBridge#v<tag>` with the current `--profile`, and take effect after restarting DSH; if the CLI cannot be found the panel shows a copyable command.
- For local link installs (`link:` / `file:`): up-to-date source shows "no download needed, reload DSH"; stale source asks you to update the local checkout (e.g. `git pull`) first.

## Listing

This plugin follows the [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) inclusion rules: it declares a `dsh.bundle` manifest, installs via `dsh plugin add`, contains real code and carries the `dsh-plugin` topic.

- **Listing status**: inclusion PR pending (awesome requires the repo to be at least 1 day old; created 2026-12-22, so the PR will be filed once eligible).
- **npm package**: `dsh-astrbot-memorybridge` (pending publication; install from the GitHub source above until then).

## Security & limitations

- `ingest` listens on `127.0.0.1` by default and accepts loopback sources only; once `ingestHost` is set to `0.0.0.0`, non-loopback requests must carry the `X-Bridge-Token` matching `ingestToken` (no token configured = always rejected). Panel write endpoints always accept loopback only.
- Companion auto-deployment only writes its own plugin directory and config file (`astrbot_plugin_memory_bridge*`); it never deletes or modifies other AstrBot plugins or data.
- Redaction on ingest: strips `sk-` keys, Bearer tokens, GitHub tokens, AWS keys, PEM private keys, mainland-China mobile numbers and 18-digit ID numbers.
- AstrBot messages are untrusted input; the bridge only converts and stores text — it never concatenates into shell / SQL / URLs.
- Retrieval quality depends on dsh-engram's own ingest & consolidation configuration; this plugin only feeds data in.

## Development & contributing

```text
DSH-Astrbot-MemoryBridge/
├── index.js           # plugin assembly: webServer route registration + lifecycle
├── client.js          # sidebar panel (React + slots)
├── lib/
│   ├── config.js      # config defaults, validation & persistence
│   ├── redact.js      # ingest redaction
│   ├── astrbot-source.js  # local AstrBot probing + ingest activity
│   ├── bridge.js      # message→memory conversion + stats + orchestration
│   ├── sink.js        # write to dsh-engram
│   ├── compat.js      # compatibility registry + read-only Self Learning import
│   ├── companion-install.js  # companion auto-deploy / config / API reload
│   ├── updater.js     # version detection & update
│   └── http-api.js    # /api/memorybridge/* routes (with token checks)
├── companion/astrbot_plugin_memory_bridge/  # companion AstrBot forwarder
└── cordis.patch.yml   # bundle manifest
```

- Bugs and feature requests go to [GitHub Issues](https://github.com/KanzakiD/DSH-Astrbot-MemoryBridge/issues).
- Changes touching message listening or loopback writes need integration verification with a local DSH + AstrBot + dsh-engram.

## Disclaimer

This project only provides a technical bridge from AstrBot messages into the dsh-engram memory palace. It provides no content hosting, bulk scraping, or access-control bypass. Users must comply with local laws, DSH and AstrBot usage policies, and keep AstrBot tokens and account configuration safe.

## License

Released under the [MIT License](LICENSE), provided "as is" without warranty.
