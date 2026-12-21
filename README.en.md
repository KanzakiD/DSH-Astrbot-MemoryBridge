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
- **Write to the memory palace**: converts messages into memory entries and writes them through the dsh-engram loopback API (`POST /api/engram/import`), supporting `user` / `project` / `shared` scopes and five kinds.
- **Companion forwarder** (optional): a tiny AstrBot plugin that pushes message events from inside AstrBot to the bridge, covering message types the AstrBot external API cannot reach.
- **Compat detection**: detects memory-related AstrBot plugins (Self Learning supported today), see [Compatibility](#compatibility).
- **Sidebar panel**: mounted on the DSH left sidebar (`sidebar.panellist` slot) showing connection status, live message stream, bridge stats, settings and updates.
- **Version-update detection**: defaults to the China mirror (`registry.npmmirror.com`), switchable to the official npm registry or GitHub Releases; supports manual and auto update.
- **Redaction on ingest**: strips common secrets, phone numbers, ID numbers before storing.
- **Zero external services**: pure loopback writes, no extra database or cloud service.

## Requirements

| Item | Requirement |
| --- | --- |
| DeepSeek Harness | `0.3.0-rc.x` or later recommended |
| dsh-engram | installed (this plugin writes into its memory palace) |
| AstrBot | 4.x (message event channel / WebSocket) |
| Node.js | 22+ (WebSocket is built into the runtime, no native deps) |

## Quick start

### Install the bridge (DSH plugin)

Prefer the DSH plugin center / market, or the CLI:

```sh
dsh plugin add dsh-astrbot-memorybridge
```

From source:

```sh
dsh plugin add github:KanzakiD/DSH-Astrbot-MemoryBridge
```

After installation, confirm the "Memory Palace Bridge" sidebar entry appears in the plugin center.

### Make AstrBot listenable

Local AstrBot: the bridge probes `127.0.0.1:6185` on startup and defaults to local when found. If the AstrBot event channel requires a token, fill it in the "Connection" card of the panel.

Cloud AstrBot: switch the listen mode to "Cloud" in the panel and fill in the WebSocket URL (e.g. `ws://host:6185/api/message`).

### Install the companion forwarder (optional, fuller coverage)

From the AstrBot root:

```powershell
Set-Location data/plugins
git clone https://github.com/KanzakiD/DSH-Astrbot-MemoryBridge.git _tmp
Copy-Item -Recurse _tmp/companion/astrbot_plugin_memory_bridge ./astrbot_plugin_memory_bridge
Remove-Item -Recurse _tmp
```

Then reload the plugin in the AstrBot WebUI and set `ingest_url` to DSH's address (default `http://127.0.0.1:5320`; use the actual DSH port — the bridge panel shows the loopback URL to use).

## Configuration

Everything is editable from the panel ("Connection" / "Memory settings" / "Updates"), saved instantly and persisted to the data directory.

| Key | Default | Meaning |
| --- | --- | --- |
| `sourceMode` | `auto` | Listen mode: `auto` (local first) / `local` / `cloud` / `off` |
| `astrbotWsUrl` | empty | WebSocket URL of the cloud AstrBot (used in `cloud` mode) |
| `astrbotToken` | empty | Token for the AstrBot event channel (optional) |
| `astrbotHttpBase` | empty | AstrBot OpenAPI base, for probing/status (auto-derived when empty) |
| `autoDetectLocal` | `true` | Probe `127.0.0.1:6185` on startup |
| `astrbotDataDir` | empty | AstrBot data dir (default `~/.astrbot/data`), used to read compatible plugin databases |
| `ingestPort` | `5320` | Standalone loopback ingest port (where the companion AstrBot plugin connects) |
| `scope` | `project` | Memory scope: `user` / `project` / `shared` |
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

The companion AstrBot forwarder scans the AstrBot plugin directory after connecting, detects memory-related plugins and reports them to the bridge; the "Compatible plugins" card in the panel shows the result and lets you **selectively import** a plugin's memories into the memory palace (read-only from its database, original data untouched).

| Plugin | Repo | Status | Memory overlap |
| --- | --- | --- | --- |
| Self Learning | [NickCharlie/astrbot_plugin_self_learning](https://github.com/NickCharlie/astrbot_plugin_self_learning) | ✅ detection + selective import | ⚠️ Possible overlap: its `memories` share the same source (the same conversations) as memories written by the bridge from the AstrBot message stream; dsh-engram merges near-duplicates and defers contradictions for adjudication — import selectively |

**Do memories overlap or conflict?** There is no hard conflict/overwrite: dsh-engram writes with four dispositions `accept` / `merge` (near-duplicate → reinforce) / `defer` (suspected contradiction → edge, awaits adjudication) / `drop`. Same-source conversations may still leave near-duplicates, which is why import is **selective** — you choose which plugins to import.

> [!IMPORTANT]
> Maintenance rule: every new compatible plugin, or every functional addition, must update:
> 1. `COMPAT_REGISTRY` in `lib/compat.js` and in `companion/astrbot_plugin_memory_bridge/main.py`;
> 2. **every new compatible plugin must state whether its memories overlap** (`memoryOverlap` field + the "Memory overlap" column above);
> 3. **every compatible plugin must support selective import** (`importable` + panel import button);
> 4. the "Compatibility" list in this README (and `README.md`);
> 5. the matching entry in `CHANGELOG.md`.

## Version updates

- Detection defaults to the China mirror `registry.npmmirror.com` (faster in China), switchable to GitHub Releases or the official npm registry.
- The panel prompts when a new version is found; you can update manually or enable auto update.
- Auto update requires the `dsh` command; when unavailable the panel shows a copyable update command and a link to the repository.

## Listing

This plugin follows the [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) inclusion rules: it declares a `dsh.bundle` manifest, installs via `dsh plugin add`, contains real code and carries the `dsh-plugin` topic.

## Security & limitations

- Writes go over loopback only; the `ingest` and write endpoints accept loopback sources only, preventing arbitrary LAN/internet writes to the memory store.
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
│   ├── astrbot-source.js  # AstrBot source (WS + local probing)
│   ├── bridge.js      # message→memory conversion + stats + orchestration
│   ├── sink.js        # write to dsh-engram
│   ├── compat.js      # compatibility registry + tracker
│   ├── updater.js     # version detection & update
│   └── http-api.js    # /api/memorybridge/* routes
├── companion/astrbot_plugin_memory_bridge/  # companion AstrBot forwarder
└── cordis.patch.yml   # bundle manifest
```

- Bugs and feature requests go to [GitHub Issues](https://github.com/KanzakiD/DSH-Astrbot-MemoryBridge/issues).
- Changes touching message listening or loopback writes need integration verification with a local DSH + AstrBot + dsh-engram.

## Disclaimer

This project only provides a technical bridge from AstrBot messages into the dsh-engram memory palace. It provides no content hosting, bulk scraping, or access-control bypass. Users must comply with local laws, DSH and AstrBot usage policies, and keep AstrBot tokens and account configuration safe.

## License

Released under the [MIT License](LICENSE), provided "as is" without warranty.
