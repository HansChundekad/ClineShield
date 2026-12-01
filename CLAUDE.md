# CLAUDE.md

**ClineShield** is a Cline plugin that checks every action Cline takes (edits, deletes, shell commands) before it runs. It scores each action with a configurable risk rubric, then allows it, asks the user or blocks it with a reason. An optional VS Code extension reads the plugin's log and shows dashboards.

**SPEC.md is the source of truth** for features, status and roadmap. Read the relevant section before starting work, and tick its checkboxes in the same commit once a feature is implemented and tested. If the spec turns out to be wrong, fix it in that commit. Future work lives in SPEC's **Backlog**: add new ideas there, not in other files.

## Docs map

| File | What it is for |
|---|---|
| `SPEC.md` | Source of truth: Backlog, open decisions, release checklist, shipped features, Cline platform facts |
| `README.md` | For users: install, how it works, config, eval results |
| `clineshield/README.md` | Extension listing on the VS Code Marketplace and Open VSX |
| `clineshield/CHANGELOG.md` | Release notes, one entry per version (plugin and extension share it) |
| `.cline-shield.example.yml` | Every config key, documented |
| `eval/README.md`, `eval/REPORT.md` | Evaluation harness and its results (`eval/results/` is raw output; never edit it) |
| `docs/superpowers/specs/` | Design records for the 2.0 features. Code comments link to them, so don't move them |
| `docs/archive/PROGRESS.md` | Frozen 1.x build log; do not update it |

Implementation plans (`docs/superpowers/plans/`) and handoff notes are working files: don't commit them.

## metrics.json

- Format: JSON array (NOT JSONL)
- Location: `{git root or workspace}/.cline-shield/metrics.json`
- Types: `clineshield/src/types/metrics.ts` (source of truth)
- Writer: `clineshield/src/metrics/writer.ts` (use `appendEvent()`; it takes the cross-process lock)
- Reader: `clineshield/src/metrics/reader.ts` (use `readEvents()`)

**All features communicate through this file. The schema is fixed: changing an event's shape is an open decision for the owner.** When a feature touches metrics.json, read `metrics.ts` first, use `appendEvent()` and never propose another format.

sessionId:
- Plugin: `ctx.session.sessionId` from Cline (fallback UUID); written on every event
- Extension: its own UUID per activation, kept in memory only (no env var); dashboards follow sessions per Decision 7

## Critical rules

### Plugin hooks
- **< 2 s internal deadline**: Cline times plugin hooks out after 3 s and then fails open
- **Never throw**: every hook error is caught and logged; a crash must not end the run
- **stderr for logs**: never print to stdout from the plugin
- **Atomic writes**: temp file + rename for shared state
- **A cloned repo can't change anything**: config comes only from `~/.cline-shield.yml` (Decision 10); never run a repo's own tools from a hook

### Plugin results
```ts
// beforeTool - block (Cline sees the reason and keeps working)
{ skip: true, reason: "ClineShield blocked this action: ..." }

// beforeTool - ask (Cline asks the user in chat; the identical action is allowed once after a plain yes)
{ skip: true, reason: "ClineShield: this edit needs the user's approval. ..." }
```

### Extension
- Must work before any plugin has run and with no LLM key (Gemini is opt-in, on click)
- Async file operations only; the extension host must not block
- Register both `onDidCreate` and `onDidChange` on watchers: on macOS an atomic write fires create, not change

## File organization

```
package.json                      // root manifest: cline.plugins -> ./clineshield/src/plugin/index.ts
.cline-shield.example.yml         // every config key
clineshield/
├── scripts/                      // check-plugin-load.ts, refresh-top-packages.js, benchmark-atomic-writes.js
└── src/
    ├── plugin/                   // the Cline plugin: index.ts, rubric/, patch/, config/, visibility/, sidecar.ts
    ├── types/metrics.ts          // metrics.json schema (source of truth)
    ├── metrics/                  // reader, writer (appendEvent), sessions, metricsRoot, tempSweep
    ├── extension.ts              // VS Code extension: activation, status bar, commands, config watcher
    ├── config/                   // configView.ts (read-only config line), setup.ts (plugin check, Create config)
    ├── sidebar/                  // dashboard.ts (pure model), MetricsSidebarProvider.ts, metrics.html
    ├── changeMap/                // aggregate.ts (pure), ChangeMapProvider.ts
    └── extension/riskAnalysis/   // explain.ts, llmAnalyzer.ts (Gemini, on click)
eval/                             // evaluation harness, tasks, REPORT.md, results/
```

## Development

- **KISS + YAGNI**: simple solutions first; build only what a SPEC item needs
- **Prove, then build**: check Cline's real behaviour (SDK source, a real CLI session) before relying on its docs, and record what you find in SPEC's Appendix
- **TDD**: tests before implementation; run `cd clineshield && npm test` before claiming anything works
  - Unit: functions in isolation (80%+ coverage target)
  - Integration: plugin hooks against a temp workspace, metrics.json updates
  - E2E: real Cline sessions in a disposable git repo (manual; record date, CLI version and commit in SPEC)

## Security checklist

- Validate YAML input (allowlist for config keys and values; cap regexes)
- Validate file paths (prevent `../../etc/passwd` injection)
- Sanitize diffs before LLM (remove secrets); never print `.cline-shield.yml` contents
- Use `child_process.spawn` with explicit args (not shell)

## Stop and ask the owner if

- Cline's plugin API doesn't match the SPEC Appendix or the docs
- The metrics.json schema needs to change
- A performance target is missed (< 2 s hooks, < 100 ms UI)
- There's a security concern (file access, LLM input, YAML parsing, network calls)

## Git workflow

**Branch naming**: `<type>/<feature-name>` (e.g. `fix/metrics-race`, `docs/cleanup-2x`)

**Commit format**:
```
<type>(<scope>): <subject>

- Detail 1
- Detail 2

Closes #X
```

**Types**: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`

**Never include**: "claude code", "written by claude", "AI-generated"

**Releases**: follow the release checklist in SPEC.md ("Releasing").
