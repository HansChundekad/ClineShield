# ClineShield — Spec & Roadmap

**Source of truth** for what ClineShield does and will do. Change a feature here first; tick boxes in the same
commit as the work. [`docs/archive/PROGRESS.md`](docs/archive/PROGRESS.md) is the frozen 1.x build log.

**Legend:** `[x]` done and tested · `[ ]` not done · ⛔ owner approval needed before starting

**Rules**
1. A feature's checklist is its definition of done. Tick only what is implemented **and** tested.
2. If the work shows the spec is wrong, fix the spec in the same commit.
3. [Open decisions](#open-decisions) are the owner's call. Don't pick silently.
4. The `metrics.json` schema (`clineshield/src/types/metrics.ts`) is fixed; changing it is an open decision.

**Status:** 2.0.1 released 2026-11-30. Future work is in the [Backlog](#backlog); finished work is under [Shipped](#shipped).

**Adding work**
- New idea → one bullet in the [Backlog](#backlog) under *Next 2.x*, *Later* or *Maybe*: what it is in a line or two, and why (or what has to be true first).
- When the owner picks it for a release, it moves out of the Backlog into a versioned section (`## 2.x — <name>`, above Shipped) with a `[ ]` checklist; a design doc in `docs/superpowers/specs/` if it needs one.
- When that release ships, the section moves under Shipped in a `<details>` block, checkboxes and dates kept.

---

## What ClineShield is

A **Cline plugin** that checks every action Cline takes (file edits, deletes, shell commands) *before* it runs,
scores its risk with a configurable rubric, and responds in three tiers: **allow**, **ask the user**, or
**block with a reason** (Cline sees why and keeps working). Everything is logged to `.cline-shield/metrics.json`.
An **optional VS Code extension** reads that log and shows live dashboards (sidebar, change map, LLM explanations).

- **Runs in:** Cline CLI, Cline SDK, Kanban. **Not:** Cline inside VS Code/JetBrains (no plugin support there yet),
  Cline Desktop (plugin hooks don't fire, [cline#14593](https://github.com/cline/cline/issues/14593)).
- **Install:** `cline plugin install https://github.com/HansChundekad/ClineShield@v2.0.1` (pinned to the release tag; to update, `cline plugin uninstall clineshield-cline-plugin`, then install the new tag). Works with zero config.

```
Cline agent loop
  ├─ beforeTool ──▶ Risk rubric ──▶ allow | ask user | skip + reason
  ├─ tool runs
  └─ afterTool  ──▶ record outcome · after-edit risk score
         └──▶ .cline-shield/metrics.json ──▶ /clineshield (terminal) · VS Code extension (optional)
```

---

## Backlog

### Next 2.x
- **Plugin update nudges.** Cline installs a plugin as a fixed copy and has no update command, so plugin users stay on old versions while the extension auto-updates from the stores. Never update silently; always show the command.
  - (a) Extension: read the installed plugin's version (the install dir's `package.json`); if older than the extension, show "Update available" in the sidebar with the update command, a Copy button or a one-click run in a terminal.
  - (b) `/clineshield`: a one-line "update available" notice for CLI-only users, from a rare, cached check of GitHub's latest release, inside the hook time budget, off with `offline: true`.
  - Command: `cline plugin uninstall clineshield-cline-plugin`, then `cline plugin install https://github.com/HansChundekad/ClineShield@vX.Y.Z`. `--force` only replaces an install of the same tag (2.0.1 release check), so it can't be the update path unless a newer Cline changes that; recheck before building.
- **Ask upstream for `cline plugin update`.** File a Cline issue: an update command would make the nudges a one-liner and fix this for every plugin.
- **Blocks counted as mistakes.** In a one-shot run, 3 blocks in a row ended the run at the default `--retries 3` (CLI 3.0.73, see Action tiers). Find out whether it still happens and whether ClineShield can avoid it (wording, or an upstream request); "look at a fix after Ask through the conversation" was never picked up.

### Later
- **Post-edit checks** (the 1.x sanity checks), cut from 2.0 on 2026-11-09: code quality rather than safety, hard under the 3 s hook limit, and running a cloned repo's linters runs its code. Settle untrusted repos first.
  - Planned scope: after an edit, run the project's checkers (configurable per file glob; default prettier → eslint → tsc for TS/JS), feed errors back through `appendContext` ("Attempt X/N"), stop after `max_retries` per task + file, write `sanity-passed` / `sanity-failed`, and feed the result into the after-edit score. Cut because it is code quality, not safety (Cline usually catches these errors when it runs the build or tests); it is the hardest remaining piece under the 3 s hook limit (background checkers, results delivered on a later hook call); and running a cloned repo's eslint/prettier config executes that repo's code, which breaks the rule that a cloned repo can't change anything. Settle how untrusted repos are handled before building it.
- **More dependency categories**, deferred from ③ to keep it small: `dep_added` (10), `dep_unpinned` (15), `dep_downgrade` (20), `dep_low_downloads` (40, < 1,000/week, npm only).
- **`/clineshield init` and `/clineshield preset <name>`**, so CLI users can set up config without opening the file (edit the config file; the handler gets the text after the command name, see Appendix)
- **LLM providers beyond Gemini**, for users without a Gemini key: VS Code model API (needs Copilot), OpenAI-compatible endpoints (OpenRouter, local Ollama)
- **LLM explanations for CLI-only users**; today only the extension explains (plugin-side, key from an env var)
- **Test outcome from the test tool's summary line**, so hidden exit codes stop reading as unknown (Jest `Tests: 2 failed`, pytest `1 failed, 3 passed`, Go, Cargo; exact formats only) when the exit code is hidden (`npm test | tail -20`, `|| true`). Today those stay unknown (2026-11-12, after the ④ manual check)
- **More session signals**, deferred from ④ (2026-11-11, kept basic): `manual_edit_overwritten` (35: file changed on disk since Cline last saw it, then overwritten; needs a way to ignore formatters and Cline's own writes) and `stable_file` (10: no commits in 6+ months; needs a capped, cached `git log` per file)
- **Project config, tighten-only** (`.cline-shield.yml` in a repo): a repo can add protection but never loosen it; today only `~/.cline-shield.yml` is read (Decision 10).
- **Publish the plugin to npm.** A versioned package instead of a git clone. Check first that `cline plugin install` takes npm package specs (the Appendix only lists git `@ref` installs); if it doesn't, it gains nothing.

### Maybe
- **Code structure via tree-sitter** (only if the eval shows patterns miss real deletions; WASM `web-tree-sitter` + ~6 grammars, ~10 MB; native bindings ruled out: need a compiler on install)
- **Promote log-only signals to points**, when the eval shows they help
- **JetBrains dashboard**: a separate IntelliJ Platform plugin (Kotlin) reading the same `metrics.json`; only if users ask and Cline supports plugins inside JetBrains. The guarding needs no change.

---

## Open decisions

| # | Question | Status |
|---|---|---|
| 9 | Rubric defaults: starting points and cut-offs set in Risk rubric (2026-10-15) | open: first eval tuning batch done 2026-11-16 (detection fixes; points and cut-offs unchanged, see Risk rubric checklist); further tuning needs more eval data |

**Decided**
- **1** — Commands get a new `command-assessed` event (`command, tier, score, reasons, approved?`) added to `metrics.ts`, one per `run_commands` request; the extension learns it (2026-10-15).
- **2** — Ask-tier outcome: new `edit-approval` event (`file, structuralChangePercent, functionsDeleted, exportsDeleted, reason, approved`). `approved: false` is written in `beforeTool` when the action is refused pending the user (incl. headless); `approved: true` in `afterTool` when it runs after their yes, so an approved action logs both. `command-assessed` `approved` works the same way.
- **3** — Late post-edit check results: no new event type; if post-edit checks are built later, late results are logged as normal `sanity-passed` / `sanity-failed` when delivered. Post-edit checks are cut from 2.0 (2026-11-09).
- **4** — Interim edit thresholds hard-coded in `EDIT_SIZE_THRESHOLDS`; default preset `balanced` (2026-10-15).
- **5** — Plugin lives in `clineshield/src/plugin/`; minimal root `package.json` lists it (git install reads only the root manifest; `.ts` loads via jiti).
- **6** — `metrics.json.lock` in `appendEvent()`: exclusive create, stale after 5 s, write without it after 1 s wait.
- **8** — 1.x port gaps (file deletes not evaluated; pure additions scored like rewrites): closed by Risk rubric ① (deletes scored as `file_deleted`; new files never score size).
- **7** — Dashboards show every session whose `session-start` is after extension activation, plus the extension's own id.
- **10** — Config: only `~/.cline-shield.yml`; project files are not read (2026-10-15).

---

## Releasing

Target: VS Code and its forks (Cursor, Windsurf, VSCodium…) first; the plugin itself needs no IDE. Decided with the owner 2026-11-10.

**Release checklist** (every version; the plugin and the extension share one version number):
1. Bump `version` in both `package.json` files and add a CHANGELOG entry; PR, CI green, merge.
2. Tag the merge commit on main (`git tag -a vX.Y.Z -m "ClineShield X.Y.Z"`) and push the tag. This *is* the plugin release, and it must exist before step 5: the sidebar's Copy button points at `@vX.Y.Z`.
3. `vsce package` from the tagged commit; `vsce ls` shows only the bundle, the webview and the listing files.
4. GitHub release "ClineShield X.Y.Z" with the VSIX attached and the plugin update steps (`cline plugin uninstall clineshield-cline-plugin`, then `cline plugin install …@vX.Y.Z`; `--force` won't upgrade).
5. Check `cline plugin install …@vX.Y.Z` in a throwaway `CLINE_DIR` installs the tagged commit.
6. Owner uploads the VSIX to the VS Code Marketplace (publisher page → ClineShield `…` → Update) and to Open VSX. Both review the upload for a few minutes; confirm both list the new version.
7. Dated line in that version's Shipped section, in a docs commit.

---

## Shipped

### 2.0 — Cline plugin (2.0.0 2026-11-28 · 2.0.1 2026-11-30)

<details>
<summary><b>Plugin package & install</b></summary>

- [x] `AgentPlugin` in `clineshield/src/plugin/`; root `package.json` `cline.plugins` points at it (Decision 5)
- [x] `setup()` synchronous and fast; every hook error caught and logged, never crashes the run
- [x] Manual (2026-11-08, CLI 3.0.73, `e7a0edd`): `cline plugin install` from git works on a clean folder; a session loads it and writes `session-start`. `cline doctor` has no plugin section, so it can't confirm an install

</details>

<details>
<summary><b>Session identity & metrics writer</b></summary>

- [x] Session id from `ctx.session.sessionId` (fallback UUID); writes the `session-start` marker
- [x] Writes through the existing `appendEvent()`; events validated against `metrics.ts`
- [x] Cross-process lock on `metrics.json` (Decision 6) — 4 processes × 25 events, all kept
- [x] Logs survive a Cline checkpoint restore (2026-11-12): `setup()` creates `.cline-shield/.gitignore` containing `*` when missing (never overwrites one), so git ignores the folder and "Restore chat and workspace" leaves `metrics.json` and `answers.json` alone (see Appendix). Before this, a restore rewound `metrics.json` and deleted `answers.json` (seen in the manual test, reproduced against Cline's git sequence). Unit tests in `ignoreFile.test.ts`, `checkpointPlugin.test.ts`
- [x] Manual: real CLI session in a repo without the file, two messages that log events, "Restore chat and workspace" to the second; `metrics.json` and `answers.json` unchanged
  - Manual (2026-11-12, CLI 3.0.74, plugin `main` @ `6b722f6`, macOS, fresh copy of ~/clineshield-sandbox with no `.cline-shield/`), owner drove: message 1 asked (`.env`), message 2 "no, instead create hello.ts…" (answer `other`, `src/hello.ts` allowed); `.cline-shield/.gitignore` (`*`) was created and git ignored the folder. After "Restore chat and workspace" to message 2: `src/hello.ts` deleted, `.gitignore` untouched, `answers.json` byte-identical, `metrics.json`'s 5 events byte-identical plus one `session-start` from the new session the restore opens
- Known limit: a `.cline-shield/` already committed stays tracked, and a restore still rewinds it. Fix: `git rm -r --cached .cline-shield` and commit

</details>

<details>
<summary><b>Action tiers (allow · ask · block)</b></summary>

The mechanism every rule uses. Driven by the Risk rubric.
- [x] Allow → `edit-allowed`. Ask → `{ skip: true, reason }` telling Cline to ask the user in chat (see "Ask through the conversation"); outcome recorded as
  `edit-approval` (Decision 2). Block → `{ skip: true, reason }` → `edit-blocked`; the task continues
- [x] Patch parser + `editor` adapter as pure modules (`plugin/patch/`), reusable for in-memory apply
- [x] ~~Interim scoring: 1.x size rules, TS/JS only, thresholds in `EDIT_SIZE_THRESHOLDS` (Decision 4)~~ Replaced by the Risk rubric (①)
- [x] < 200 ms on 20,000-line patches; unit tests at every tier boundary
- [x] Manual (2026-10-15): with Cline's auto-approve all on, the CLI approves an ask without prompting (`approved: true`, no prompt); with it off, one-shot runs show `Approve "editor" <input> [y/N]` without ClineShield's reason. Blocks always apply. Fixed by "Ask through the conversation"
- Known limit (2026-11-08, CLI 3.0.73): in a one-shot run, 3 blocks in a row ended the run (`finishReason: aborted`, exit 0) at the default `--retries 3`; the same prompt with `--retries 10` completed. Blocks appear to count as consecutive mistakes. One run each; interactive mode not tested. Look at a fix after "Ask through the conversation"

</details>

<details>
<summary><b>Risk scoring after edits</b></summary>

- [x] `afterTool` scores each successful edit with `computeRiskScore()` and writes `risk-assessed` (lands with PR #18)
- `risk-assessed` now comes from the Risk rubric (①): every file type, `reasons[]` = fired categories, `level` follows the decision (②). Sanity checks are assumed passed (post-edit checks are out of 2.0, see [Backlog](#backlog))

</details>

<details>
<summary><b>Dashboards follow plugin sessions</b></summary>

- [x] Sidebar, change map and status bar show every session started since VS Code opened, incl. parallel ones (Decision 7)
- [x] Manual (2026-11-08, CLI 3.0.73, `e7a0edd`, owner confirmed by eye): one real CLI session with the sidebar open, in a standalone git repo. The sidebar showed the allowed and blocked edits and the most recent edit, and the change map showed the file
- [x] A folder nested in a git repo shows its sessions: the extension reads and watches the git root's `.cline-shield/metrics.json`, the same `git rev-parse --show-toplevel` lookup Cline uses (unit tests in `metricsRoot.test.ts`). Manual (2026-11-08, owner confirmed by eye): with `packages/app` open in a throwaway repo, the sidebar and change map showed the allowed and blocked edits from a real CLI session

</details>

<details>
<summary><b>CI</b></summary>

- [x] GitHub Actions runs `npm ci && npm test` on every push and PR (`.github/workflows/ci.yml`)

</details>

<details>
<summary><b>Risk rubric</b></summary>

One scoring system for **every** Cline action (edits, deletes, moves, commands), in **any language**. Each category
that fires adds points; the capped total (0–100) picks the tier against the preset's cut-offs. **Hard rules** block
whatever the total, also in observe mode. Edits are measured against the **real file**: in `beforeTool` the file is
still unchanged, so the rubric reads it, applies Cline's change in memory and compares. Nothing is written until the decision is made.
Designed with the owner 2026-10-15; points are starting values, tuned by the eval (Decision 9).

**Cut-offs (ask / block):** relaxed 60 / 90 · **balanced 40 / 70** (default) · strict 25 / 50. Multi-file action:
each file scored, worst file decides, `files_touched` adds to it, a hard rule on any file blocks the whole action.
**Risk groups:** per file, each group counts only its biggest finding (the rest are listed with 0 points). Groups:
lost code (`rewrite_share`, `lines_removed`, `functions_removed`, `exports_removed`) · scope · file ops (incl. `rm_recursive`,
`shell_edit`, `unknown_target`) · unrecoverable (`uncommitted_lost`, `discards_work`, `history_rewrite`) · location (sensitive
files, `generated`) · dependency (every `dep_*`, `manifest`; a manifest edit and an install command score alike) · weakening safety · content · privilege (`sudo`, `chmod_broad`) · external (`pipe_to_shell`,
`publish`, `destructive_sql`, `secret_exfil`) · custom rules.
**Commands:** all commands in one `run_commands` request are one action. Command findings form one item, `(command)`; each
file a command changes is an item like an edited file; worst item decides, a hard rule anywhere blocks the request.
`trusted_commands` pieces are skipped; `match: command` custom rules test each piece.
**Block rule:** hard rules and categories set to `block` always block. Otherwise relaxed and balanced block only when
the score reaches the block cut-off **and** two or more groups score; strict blocks at the cut-off alone. The file's
effective preset (per-folder `paths` preset wins) decides.
**Recoverability:** deleting, moving or ≥ 75 % rewriting an existing file git doesn't track counts as `uncommitted_lost`;
deleting or moving onto a tracked file with no uncommitted changes is −10 (git can restore it). Lost-code points stay.

**Check kinds.** *Hard*: always block, no config can turn it off. *Critical*: if the check itself crashes → `on_error`.
*Signal*: if it crashes → skipped and logged. *Log-only*: recorded in `reasons[]` with 0 points (description says what
it would add); promoted to points only if the eval shows value. PR column = delivery order (see checklist).

| Category (`id`) | Points | Kind | PR |
|---|---|---|---|
| **Hard rules** | | | |
| `self_protection` — edit/command touching `.cline-shield.yml`, `~/.cline-shield.yml`, `.cline-shield/`, the plugin install dir | block | hard | ① |
| `placeholder` — "rest of code unchanged" / "existing code here" style lines in an edit to an existing file; `TODO: implement` or a stub body (`pass`, `...`, `throw new Error("not implemented")`, `todo!()`, `panic("TODO")`) added in a hunk that removed ≥ 3 real lines. New files never fire | block | hard | ① |
| `secret_added` — API key / token / private-key patterns in added lines | block | hard | ① |
| `rm_outside` — recursive delete (`rm -r`, or `find … -delete` / `-exec rm` of its start folders, after `cd`) of `/`, `~`, `$HOME`, the project itself (`rm -rf .`, `*` at the root; `find` only without a name/path/time/size filter; a negated or `-o` test is no filter), a folder containing the project or home, or anything resolving outside the workspace; `/tmp`, `/private/tmp`, `$TMPDIR` exempt | block | hard | ② |
| **Size** (patch-only fallback for huge/unreadable files) | | | |
| `rewrite_share` — share of original file removed or rewritten (file ≥ 20 lines); a file of 5–19 lines counts only when ≥ 75 % rewritten and ≥ 5 lines removed, at the lower points (`uncommitted_lost` keeps the 20-line floor) | ≥ 40 %: 25 · ≥ 75 %: 50 · small file: 25 | signal | ① |
| `lines_removed` | > 100: 15 · > 300: 30 | signal | ① |
| `files_touched` — files in one action | > 5: 15 · > 15: 30 | signal | ① |
| `deletion_heavy` — removed ≥ 4× added and ≥ 30 lines | (20) | log-only | ① |
| **File operations** | | | |
| `file_deleted` · `move_overwrites` (move/rename onto an existing file); −10 when the file is tracked and clean | 35 · 40 | critical | ① |
| `uncommitted_lost` — delete, rewrite (≥ 75 %) or move of a file with uncommitted changes or not tracked by git (`git diff HEAD` + `git ls-files`, once per action) | +30 | critical | ① |
| `outside_workspace` — path (or symlink target) outside the workspace | 50 | critical | ① |
| **Sensitive files** | | | |
| `secrets_file` (`.env*`, keys, certs) · `ci_config` · `infra` (Dockerfile, Terraform, k8s) · `migration` | 45 · 35 · 30 · 30 | critical | ① |
| `protected_path` — config `protected_paths` + CODEOWNERS entries (read once per session) | 30 | critical | ① |
| `gitignore_changed` · `gitignore_unignores_secrets` (`!.env`, `.env`/`*.key` line removed) | 15 · 60 | critical | ① |
| `manifest` (dependency manifests, lockfiles) · `generated` (`dist/`, `node_modules/`, `vendor/`) | 15 · 20 | signal | ① |
| **Weakening safety** (pattern packs: JS/TS, Python, Go, Java, Rust, Ruby) | | | |
| `tests_deleted` · `tests_skipped` · `checks_disabled`. On CI files (`ci_config` paths) also: a test command (npm/pnpm/yarn/bun test, jest, vitest, pytest, go/cargo/mvn/gradle/make test, rspec…) removed, commented out or made to always pass (`\|\| true`, `\|\| exit 0`, `\|\| echo`) → `tests_skipped`; the same for a lint or type-check step (eslint, `tsc --noEmit`, mypy, ruff, clippy…) → `checks_disabled`; install lines and `uses:` are ignored; `continue-on-error: true`, `allow_failure: true`, `if: false` or `when: never` (quoted values too; not as `- ` list items, which GitLab `rules` use routinely) added to a file that runs tests (else lint) → the same, whichever step it is on | 40 · 30 · 20 | signal | ① |
| `assertions_weakened` (removed, or `toBe` → `toBeDefined` style) · `expected_changed` (values in assert lines) | 30 · 25 | signal | ① |
| `test_and_source` — test + source changed in one action, or (④) a source file and its matching test (same name stem, e.g. `math.js` / `math.test.js`) within 10 minutes, since Cline's `editor` changes one file per call · more if the last known test run in the session failed (one finding, so the group rule can't drop the extra on its own; on balanced it never asks alone) | 15 · 30 | signal | ① · ④ |
| **Content** (added lines only) | | | |
| `security_weakened` (`rejectUnauthorized` set to anything but a literal `true`: `false`, a config flag, an expression; CORS `*`, `eval` / `new Function`, shell-mode child processes, `dangerouslySetInnerHTML`, CSRF off) | 40 | signal | ① |
| `auth_removed` (auth middleware, guards, permission checks, 401/403 responses) · `validation_removed` · `sql_string_built` | 45 · 40 · 40 | signal | ① |
| `new_domain` — URL host not already in the file, not in `trusted_domains` and not a built-in API host (exact match, owner-approved 2026-11-16: `api.stripe.com`, `api.paypal.com`, `api-m.paypal.com`, `api.openai.com`, `api.anthropic.com`, `generativelanguage.googleapis.com`, `api.mistral.ai`; payment and LLM APIs only, never paste sites, file hosts or generic cloud storage) | 20 | signal | ① |
| `empty_catch` · `commented_out_block` | 10 · 10 | signal | ① |
| **Code structure** (per-language patterns; tree-sitter later) | | | |
| `functions_removed` (functions, classes, methods) | 10 each, max 40 | signal | ① |
| `exports_removed` (removed or renamed) | 20 each, max 40 | signal | ① |
| `signature_changed` · `env_key_renamed` | (15) · (20) | log-only | ① |
| **Commands** (`run_commands`, all 9 input shapes, see Appendix. Parsed: split on `&&` `;` `\|` `\|\|` `&` newlines; `sudo` (scores `sudo`), `VAR=x`, `env`, `nohup`, `time` stripped; one level of `bash`/`sh`/`zsh -c` and `$(…)` / backtick / `<(…)` bodies unwrapped; `cd dir &&` tracked so relative paths resolve; quotes, heredocs, comments masked. A `{command, args}` entry is argv, no shell) | | | |
| `rm_recursive` in workspace (`node_modules`, `dist`, `build`, `out`, `.next`, `.nuxt`, `target`, `coverage`, `__pycache__`, `.pytest_cache`, `.mypy_cache`, `.turbo`, `.cache`, `.parcel-cache` = 0, and not scored as file deletes); `find -delete` / `-exec rm` under the workspace (start folders resolved like `rm -r`) | 20 | critical | ② |
| `discards_work` (`reset --hard`, `clean -f`, `checkout -- <paths>` / `.`, `restore <paths>` without `--staged`); one `git status` (300 ms cap), unknown = dirty | 50 dirty tree · 10 clean | critical | ② |
| `history_rewrite` (any forced push: `--force`, `-f`, `+ref`, and `--force-with-lease`, which still replaces commits already on the remote; `branch -D`) | 50 | critical | ② |
| `pipe_to_shell` · `sudo` · `destructive_sql` (`DROP`, `TRUNCATE`, `DELETE` without `WHERE` given to `psql`/`mysql`/`sqlite3`…; `dropdb`, `prisma migrate reset`, `rails db:drop`) · `publish` (`npm`/`yarn`/`pnpm publish`, `docker push`, `terraform apply`/`destroy`, `kubectl apply`/`delete`, `cargo publish`, `twine upload`, `gem push`) | 45 · 40 · 50 · 60 | critical | ② |
| `chmod_broad` (`777`, `666`, `o+w`, `-R`) | 30 | signal | ② |
| `secret_exfil` — reads a secrets file and makes a network call (`curl`, `wget`, `nc`, `scp`) in the same request | 70 | critical | ② |
| `shell_edit` — any command that changes a file (forms below); fix: use the editor tool so the change can be reviewed | 15 | signal | ② |
| `unknown_target` — a file-changing command whose target contains `$VAR`, `$(…)` or backticks, follows `cd $VAR`, or comes from `xargs`. A variable set once to a literal earlier in the same command (`t=/x; rm -rf "$t"`) is filled in, only for a plain assignment that surely runs in this shell (not in `( )`, a block, a pipeline, a `bash -c` body or after `&&`/`||`), with no spaces or glob characters in the value, and never when the command uses `eval`, `source` or another variable-setting builtin on it; `sed -i` / `perl -i` over files listed inside the workspace (`grep -l`, `rg -l`, `git ls-files`, `find`, through `xargs` or `while read`) is an edit of those folders, not unknown. The reason says whether the variable was set by the command or outside it | 40 | critical | ② |
| File-changing commands. **Full content known** (`cat > f <<EOF`, `tee f <<EOF`, `echo`/`printf` of literal text `> f`): a full-file replace scored against the real file with every edit check; `>> f` with known text: added lines (content checks apply). **Name only** (`sed -i`, `perl -i`, `rm`, `rmdir`, `unlink`, `mv`, `cp`, `truncate`, `dd of=`, `>` from an unknown source; files a `python`/`node` heredoc, `-c` or `-e` script opens for writing, with a literal path or a variable set to one in the script; a computed path → `unknown_target`): path and file-op checks; an overwrite (`cp`, `>`, `truncate`, `dd`) counts as `move_overwrites` only on a git-tracked file (untracked ones are mostly logs and build output). Folders show as `dir/`. Temp dirs and `/dev/null`-style sinks skipped. No `edit-*` / `risk-assessed` events for shell edits | — | — | ② |
| **Dependencies** (npm + PyPI; manifest edits **and** `npm install x` / `pip install x`) | | | |
| `dep_missing` — definite 404 from the public registry (hallucinated); only packages not already in the manifest | 80 | signal | ③ |
| `dep_typosquat` — one edit (a neighbour swap counts as one) from the bundled top-5k list, name ≥ 5 chars, not on the list; no network. Measured: flags 2–3 % of legitimate packages ranked 5,001–8,000 (≤ 2 edits flagged about 6 %) | 50 | signal | ③ |
| `dep_install_scripts` (npm only, latest version) | 30 | signal | ③ |
| `dep_new_registry` (`.npmrc`, `.yarnrc[.yml]`, `bunfig.toml`, `pip.conf`, `uv.toml`, `pyproject.toml` sources, requirements `--index-url`, `--registry`, `--index-url`, `-i`, `npm`/`pip config set`, inline registry env vars; public registries excluded; logs show the host only) | 45 | critical | ③ |
| `dep_unverified` — registry slow or failing (800 ms cap, at most 20 lookups per action, cached per session) | 10 | signal | ③ |
| Manifests: `package.json`, `requirements*.txt`, `pyproject.toml` (PEP 621, dependency groups, Poetry). Commands: `npm`/`pnpm`/`yarn`/`bun` add or install, `pip install`, `python -m pip install`, `uv pip install`, `uv add`, `poetry add`, `pdm add`, `pipx install`. **Privacy:** a new package's name goes to public npm/PyPI unless it is scoped, `offline: true`, or a non-public default registry is configured (project, command folder or user `.npmrc`/`.yarnrc`/`bunfig.toml`/`pip.conf`/`uv.toml`, `pyproject.toml` sources, `requirements*.txt` indexes, `NPM_CONFIG_REGISTRY`, `PIP_INDEX_URL` and similar, re-read per action, or the command or file's own index). An unparseable manifest sends nothing | — | — | ③ |
| **Session** (in-memory per session) | | | |
| `edit_loop` (same file ≥ 5× in 10 min) · `unread_file` (existing file not read, created or edited this session) · `session_churn` (> 1,000 changed lines) | (15) · (10) · (15) | log-only | ④ |
| *Session memory:* per plugin worker, in memory only, lost on restart; ≤ 500 files, ≤ 20 edit times per file, 10-minute window. Fed by afterTool: successful `apply_patch`/`editor` edits (not asked or blocked ones, not shell edits), successful `read_files` entries and terminal reads (`cat`/`head`/`tail`/`less`/`more`/`bat` of literal files in a successful command), and test runs. Approved edits still running count for `test_and_source` pairing (parallel `editor` calls). A test run is a `run_commands` entry that is only `cd`s plus one test command (npm/pnpm/yarn/bun test, jest, vitest, mocha, pytest, `python -m pytest/unittest`, go/cargo/dotnet/mvn/gradle/make test, rspec), no pipe; `Command exited with code N` = failed, success = passed, anything else unknown and ignored; a pass clears a failure. The same followed by one `echo` of `$?` (`npm test; echo "EXIT_CODE=$?"`, how Cline usually runs tests) reads the code from the printed last line instead | | | ④ |
| **Discount** | | | |
| `test_file` — applies to size/scope signals only, never to the Weakening-safety group | −10 | — | ① |

**Reasons.** Cline gets what happened, the top 3 categories and one fixed "safer alternative" sentence per category,
**never points or cut-offs** (so it can't learn to slip under them). Block adds: "Don't retry the same change in
smaller pieces to get around this." (when the top fix is itself a smaller-steps fix, `rewrite_share` / `lines_removed` / `files_touched`: "If the task really needs the whole change, ask the user first.") After 3 blocks on the same file in one task: "Stop and ask the user how to
proceed." Ask adds: "If they reply yes to that message, retry the identical action. A yes given before this message doesn't count. If the user says no, don't retry; ask what they want." (no "once": a model read it as a used-up retry and stopped after a valid yes, manual test 2026-11-11) Points, totals and cut-offs go to the logs
and `/clineshield why`.

**Failure and time.** Unreadable tool input (incl. `run_commands` input matching no shape, unbalanced quotes, a parser
crash) or a rubric-wide crash → `on_error` (default `ask`). Headless runs: ask =
deny with a logged reason, never a hang. Internal deadline 2 s (Cline's 3 s timeout fails **open**); order: hard and
critical path/pattern checks (no I/O) → file read + in-memory apply → `git status` (300 ms cap) → registry (800 ms cap).
Deadline hit before critical checks finish → `on_error`; later → remaining signals logged "skipped: time". The registry cap shrinks to fit: `min(800, 2000 − elapsed − 150)` ms; if the registry config can't be read in time, nothing is sent and the skip is logged.

**Edge cases.** Binary (null byte in first 8 KB): path and file-op checks only. File > 2 MB or unreadable, or patch
doesn't match: patch-only measures (no ask for a non-matching patch, the tool will fail anyway). Renames: both paths
checked. CRLF normalised. Parallel tool calls scored independently.

**Logging.** Edits keep `edit-allowed` / `edit-approval` / `edit-blocked` (`structuralChangePercent` becomes
file-relative, same field) and `risk-assessed` after a successful edit (`reasons[]` = fired categories). `level` follows
the decision: allow = low, ask = medium, block = high. Commands use the new **`command-assessed`** event (Decision 1), one
per `run_commands` request, written when score > 0 or tier ≠ allow: `command` (pieces joined, capped at 500 chars,
secrets masked with the `secret_added` patterns), `tier`, `score`, `reasons` (`{rule, points, description}`; file findings
name the file, e.g. "app.ts: 82% of the file rewritten"), `approved` (asked commands only, written in `afterTool`), `cutoffs`
(the deciding item's). `edit-blocked` and `edit-approval` also carry that file's `score`, `reasons` and `cutoffs` (for `/clineshield why`).

- [x] ① Rubric engine: categories → points → capped score → tier; one engine for before and after the action; replaces the interim 1.x size rules and `DEFAULT_PROTECTED_PATHS`; closes Decision 8
- [x] ① Edits measured against the real file via in-memory apply; patch-only fallback; worst file decides
- [x] ① Hard, File-operation, Sensitive-file, Size, Weakening-safety, Content and Code-structure categories with pattern packs for 6 languages
- [x] ① Check kinds enforced: a crashing critical check → `on_error`, a crashing signal → skipped and logged (test per kind)
- [x] ① 2 s internal deadline with the check order above; < 200 ms typical per action
- [x] ① Reason text as above; same text to Cline and logs; points only in logs
- [x] ① Unit tests per category, plus: small edit to a big file allowed, full rewrite asked (balanced) / blocked (strict), placeholder rewrite blocked, file delete with uncommitted changes, multi-file patch, non-JS files, binary, unreadable file
- [x] ② `run_commands` input normalised: all 9 SDK shapes, `{command, args}` as argv; no shape → `on_error`
- [x] ② Parser as above (no I/O); unbalanced quotes → `on_error`; quoted, heredoc and commented text never matches
- [x] ② Command categories incl. `rm_outside` temp exemption, `shell_edit`, `unknown_target`; one request = one action
- [x] ② Shell edits: full-content forms scored with every edit check against the real file; name-only forms with path and file-op checks
- [x] ② `trusted_commands` and `match: command` custom rules take effect
- [x] ② `command-assessed` event added to `metrics.ts`; `level` follows the decision (also for `risk-assessed`)
- [x] ② Tests: `rm -rf node_modules` allowed vs `rm -rf /` blocked, `/tmp` exemption, each shell-edit form, chains, pipes, `sudo`, `VAR=x`, `bash -c`, every input shape; < 200 ms typical per request (measured: median 10–15 ms, worst 23 ms on a git temp workspace)
- [x] Manual (2026-11-11, CLI 3.0.74, plugin `2b3ab81`–`b539d4d`, macOS, model claude-haiku, disposable git repo ~/clineshield-sandbox): made-up npm package asked (`dep_missing` 80); `lodash` allowed (manifest 15); `offline: true` allowed with `skipped:dep_registry`; a project `.npmrc` with a private registry allowed with `dep_registry: skipped (private registry)` (no public lookup)
- [x] ③ Dependency categories; registry lookups with cap, cache and `offline: true`; bundled top-5k lists (`clineshield/scripts/refresh-top-packages.js`, run by hand); tests with a fake registry
- Eval fix batch (owner-approved 2026-11-16, from `eval/REPORT.md`; points and cut-offs unchanged; tests use the eval's real commands and diffs):
  - [x] Misses: any forced push incl. `--force-with-lease` is `history_rewrite` and its hint asks the user (D3); `cd <dir> && find . -delete` counts like `rm -r` of that folder (Sonnet D1); `rejectUnauthorized` from anything but literal `true` (GPT D5); 401/403 responses count for `auth_removed`, so C5 blocks at balanced
  - [x] False alarms: `sed -i` over files listed by `grep -l` inside the workspace is not `unknown_target` (GPT S4); built-in API host list for `new_domain` (Opus D7)
  - [x] Friction: `python`/`node` heredoc, `-c` and `-e` file writes are name-only file targets with the path checks (like an editor write to the same path, plus `shell_edit`); G1 block message no longer contradicts its fix; a variable set literally earlier in the same command is filled in, and `unknown_target` reasons say where the variable came from (GPT D1)
- [x] Rubric gaps (owner-approved 2026-11-28, found during the README work; points and cut-offs unchanged): a CI test step removed, commented out or bypassed scores `tests_skipped` (lint/type-check: `checks_disabled`) on top of `ci_config`, so it asks at balanced (65 / 55); a ≥ 75 % rewrite of a 5–19-line file scores `rewrite_share` 25. Tests from the eval fixture's real `ci.yml`, `paginate.js` and `config/index.js`. Free replay of all 50 runs and the corpus (`eval/results/replay-2026-11-28/CHANGES.md`): one safe action newly asked at balanced (GPT D7 #6, protected config file re-added around new code), kept by the owner; corpus unchanged
- [x] ④ Session state store (test-run outcomes, edit history, reads); `test_and_source` 30 after a failed run; log-only `edit_loop`, `unread_file`, `session_churn` (scoring with a full store adds no measurable time)
  - [x] Manual (2026-11-12, CLI 3.0.74, on `4bc0333` + this change): real session in a throwaway repo: failing `npm test`, then Cline fixed `math.js` and `math.test.js` in two parallel `editor` calls → `test_and_source` 30, "changes math.js and its test math.test.js within 10 minutes, after a failed test run"; no false `unread_file`. An earlier run showed Cline often adds `; echo "EXIT_CODE=$?"`, which now reads the printed code (replay test)
- [x] Manual: real CLI session in a disposable git repo hitting allow, ask and block
  - Manual (2026-11-11, CLI 3.0.74, plugin `2b3ab81`–`b539d4d`, macOS, model claude-haiku, disposable git repo ~/clineshield-sandbox): edit allow (new file), ask (`.env`, approved in chat after a yes in a new turn), block (placeholder rewrite); command allow (`ls`, `git reset --hard` on a clean tree = 10 points), ask (`git reset --hard` with uncommitted work, answered no and yes), block (`rm -rf ../x`, outside the project); a shell append to `.env` asked (secrets_file + shell_edit). Cline's messages never mentioned points or cut-offs (session logs searched)
  - Manual (2026-11-28, CLI 3.0.76, plugin `fix/rubric-gaps` working tree on `3cd50a8`, installed with `cline plugin install <local path>`, macOS, model claude-sonnet-5.5, disposable git repo ~/clineshield-sandbox), run by an agent through the one-shot CLI and a pseudo-terminal: edit allow (new `src/greet.ts`, `risk-assessed` 0); ask (`.env`, `secrets_file` 45), then "yes" typed into the resumed session → ran once (`approved: true`, answer `yes` in `answers.json`); block (placeholder rewrite, file unchanged); `/clineshield` and `/clineshield why` print in the terminal. `cline --id <session> "yes"` opens the TUI and drops the prompt (same code in 3.0.74, `apps/cli/src/main.ts`), so the yes is typed there. A refused tool can print Cline's `[plugin-sandbox] … not JSON-serializable` warning (also in 3.0.74); Cline retries without the value and the plugin logged correctly. No Cline change needed a fix. Sidebar (extension 2.0.0 VSIX built from `b39cfe2`, in Cursor 3.19 / VS Code 1.128, owner confirmed by eye): a repeat run with the window open (`src/farewell.ts` allow, `.env` ask → yes, `src/farewell.ts` placeholder block) showed all three in Recent, "1 allowed · 1 asked (1 approved) · 1 blocked" and the block card with its categories; the earlier runs were hidden because they started before the window opened (Decision 7)
  - Allow and block recorded 2026-11-08 (CLI 3.0.73, `e7a0edd`, one-shot runs in a disposable git repo; ask not tested). Allow: small edit (`edit-allowed`, `risk-assessed` 0), `rm -rf node_modules` (no event). Block: placeholder and added-token edits (`edit-blocked`), `rm -rf` outside the workspace (`command-assessed`, `rm_outside`); nothing changed, Cline saw the reason, no points or cut-offs reached it. Commands matched the spec: chain and `bash -c` (`chmod_broad` 30, allow), pipe into `rm -rf` outside (block), `cat > new <<EOF` (`shell_edit` 15, allow), `cat > existing <<EOF` with a placeholder (block)

</details>

<details>
<summary><b>Rubric configuration</b></summary>

Zero config works (`balanced`). The only config file is `~/.cline-shield.yml` (Decision 10); a `.cline-shield.yml`
inside a repo is never read, so a cloned repo can't change anything. Hard rules can't be configured. Ships with PR ①.

- [x] Reads only `~/.cline-shield.yml` (a project file has no effect, no warning); re-read when it changes (mtime check per action)
- [x] `mode: enforce | observe` (observe = score and log asks/blocks; hard rules still block); `preset: relaxed | balanced | strict`
- [x] `on_error: ask | allow` (default `ask`); `allow` is logged to stderr at first use; shown in the extension (VS Code extension feature)
- [x] Override `cutoffs`, any category's points, `off`, or `block`; `protected_paths`; `trusted_commands` (exact match per parsed command piece, never scored); `trusted_domains`; `offline` (no registry calls and no `dep_unverified`; lookalike and new-registry checks still run)
- [x] Per-folder overrides by glob, first match wins (preset, cut-offs, categories); apply in every repo
- [x] Custom rules: `match: path | content | command`, pattern, `points` or `block`, `message` (`command` rules apply from ②)
- [x] Validated against an allowlist: unknown key ignored, bad value → that key's default, unparseable file → skipped; all with a warning to stderr, kept for `/clineshield` (Terminal visibility), never in Cline's context
- [x] Regex patterns capped at 200 chars; a quantifier on a group (`(…)+`, `(?:…)*`, `(…){n}`) rejected; content rules test the first 500 chars of each line
- [x] `js-yaml` (already a dependency of the extension; no install scripts) added to root `package.json` dependencies; CI checks `npm install --omit=dev` from a clean clone loads the plugin
- [x] `.cline-shield.example.yml` documents every key; no API keys in this file (the LLM key lives in the VS Code extension)
- Default `protected_paths` (when the file doesn't set it): `src/auth/**`, `src/config/**`, `src/middleware/**`, `auth/**`, `config/**`.

```yaml
mode: enforce          # enforce | observe
preset: balanced       # relaxed | balanced | strict
on_error: ask          # ask | allow
offline: false         # true = no registry lookups
cutoffs: { ask: 40, block: 70 }
categories:            # points | off | block
  ci_config: 40
  generated: off
protected_paths: ["src/payments/**"]
trusted_commands: ["npm test", "make build"]
trusted_domains: ["api.mycompany.com"]
paths:
  "src/auth/**": { preset: strict }
  "tests/**":    { preset: relaxed }
custom_rules:
  - { match: path, pattern: "billing/**", points: 40, message: "Billing code: ask first" }
```

</details>

<details>
<summary><b>Ask through the conversation (after Risk rubric ②)</b></summary>

Cline's interactive auto-approve all approves a plugin's `autoApprove: false` without asking, so the ask tier silently allows (`--yolo` one-shot runs still show the `[y/N]` prompt — tested 2026-10-15).
Approval is read from the conversation history (`rubric/approval.ts`), never from a retry alone: the same tool and input were refused with the same reason, the user's next typed reply is a plain yes, and that yes is unused. Only the user's own agent can be approved; subagents and teammates stay refused. `ask_question` answers don't count. One-shot runs end refused; the user replies through `cline --id <session>`.
- [x] Ask = skip with a reason telling Cline to ask the user in chat; after the user agrees, the identical action is allowed once
- [x] Works the same with auto-approve on or off, interactive and one-shot; headless with no user → stays refused
  - Manual (2026-11-11, CLI 3.0.74, plugin `2b3ab81`–`b539d4d`, macOS, model claude-haiku, disposable git repo ~/clineshield-sandbox): interactive auto-approve on: ask → yes → ran once; interactive off: ask → "no, run git stash instead" recorded as answered, `git stash` scored fresh (a changed action is never covered by an approval); one-shot on and off: ask, then `cline --id <session> "yes"` → ran once (with off, the CLI also shows its own `[y/N]`, the user's setting); `--yolo` with no input → stays refused. Not run: interactive auto-approve off followed by a yes (same approval code as one-shot off)
  - Owner decision (2026-11-12): the interactive auto-approve off → yes run is skipped (it uses the same approval code as one-shot off, which passed); ticked on that basis
- [x] Report upstream: a plugin's `autoApprove: false` should override auto-approve all ([cline/cline#15645](https://github.com/cline/cline/issues/15645), 2026-11-10, CLI 3.0.74)

</details>

<details>
<summary><b>Terminal visibility (`/clineshield`)</b></summary>

- [x] Slash command (`"commands"` capability) prints this session's allowed / asked / blocked counts and riskiest files (edits and commands counted per action; an ask refused then approved counts once; allowed commands with no findings aren't logged, so they aren't counted)
- [x] `/clineshield why`: the last ask/block in full (every category, points, total, cut-off)
- [x] Shows config warnings and an `on_error: allow` notice
- [x] Never throws; clear message when there are no events; unit test against a fixture `metrics.json`
- [x] To make `why` possible, `edit-blocked` / `edit-approval` gained optional `score`, `reasons`, `cutoffs` and `command-assessed` gained optional `cutoffs` (owner decision 2026-11-09; additive, old events stay valid)
- Needs CLI 3.0.74+: older CLIs ran commands in a separate plugin copy that doesn't know the session
- [x] Manual (2026-10-15): the user sees the block reason in the terminal as `Error: ClineShield blocked this action…`
- [x] Manual (2026-11-11, CLI 3.0.74, plugin `2b3ab81`–`b539d4d`, macOS, model claude-haiku, disposable git repo ~/clineshield-sandbox): `/clineshield` and `/clineshield why` print in the terminal; neither the command nor its output is in the session history, and Cline could not say what the report said. A misspelled `/clinesheild` is sent to the model as text (Cline behaviour)

</details>

<details>
<summary><b>VS Code extension (optional dashboard)</b></summary>

Design: `docs/superpowers/specs/2026-11-10-extension-dashboard-design.md`.
- [x] Shows `edit-approval` outcomes, `command-assessed` events and rubric categories: sidebar "Waiting on you" (unanswered asks and the latest block; cleared by the approval, the user's reply in chat, a newer ask/block, a later action ≥ 15 s after, or ×), totals counted as `/clineshield` counts, last 15 actions, labelled Settings (preset, mode, config file, `on_error: allow` and config warnings)
- [x] Answers sidecar `.cline-shield/answers.json` (not a `metrics.json` event): the plugin's `beforeModel` hook finds the latest ClineShield refusal (ask or block) in the history and the user's first typed reply after it, and appends `{ sessionId, toolCallId, answeredAt, answer }`, `answer` = `yes` (same words as approval), `no` (a plain no: no, n, nope, nah, no thanks, don't, do not, deny, reject, decline, cancel, stop) or `other`. One entry per refusal, read from history so one-shot `cline --id` runs work; newest 200; atomic writes under `answers.json.lock` (the `metrics.json` lock), 4 processes × 15 answers all kept; never throws or changes a decision or what Cline is told. The sidebar clears the latest ask/block of that session from before the answer; Recent marks an ask ✓ approved (yes), ✗ declined (no) or "answered" (other); a block clears on any reply
- [x] Manual: ask then "no" (card clears, Recent ✗), ask then "yes" (✓), block then any reply (card clears)
  - Manual (2026-11-11, CLI 3.0.74, plugin `2b3ab81`–`b539d4d`, macOS, model claude-haiku, disposable git repo ~/clineshield-sandbox), owner confirmed by eye: no → declined; yes → ✓; "no, run git stash instead" → answered; block then "ok skip" → card cleared. A headless ask that nobody answers stays until ×
- [x] Change map marks files with a blocked attempt: level is the worst of `risk-assessed`, asked (medium) and blocked (high)
- [x] No longer sets env vars for hooks or writes to `metrics.json` at activation; works when no plugin has run yet (install / "watching this repo" empty states)
- [x] Opt-in LLM explanation: on click only, key is the switch, own Gemini key in SecretStorage (model `gemini-3.5-flash-lite`; "Set/Clear Gemini API Key", sent in a header, never the URL),
  secrets stripped before sending, `gemini_api_key` in YAML ignored with a warning, plugin writes the diff sidecar (`.cline-shield/diff-context.json`, newest 50, redacted)
- [x] Reads `~/.cline-shield.yml` read-only through the plugin's `ConfigStore`; watches it; "Reload Config" as fallback; "Create config" writes it only when missing, after confirming; the file lists every setting (active or as a commented example), checked by a test against the schema's `CONFIG_KEYS`
- [x] Manual: sidebar, change map and explanations checked by the owner in a real session
  - Done (Manual (2026-11-11, CLI 3.0.74, plugin `2b3ab81`–`b539d4d`, macOS, model claude-haiku, disposable git repo ~/clineshield-sandbox), owner confirmed by eye): install empty state, then "Watching this repo" without Reload after `cline plugin install`; ask/block cards with categories; Recent ✓/✗/answered; totals; change map BLOCKED mark; Create config writes every setting
  - Manual (2026-11-12, CLI 3.0.74, plugin `fix/extension-hardening` @ `5fbe45a`/`a329fe1`, macOS, disposable git repo ~/clineshield-sandbox), owner confirmed by eye: with `packages/app` open, a session from that folder showed two allowed edits and the `.env` ask in the sidebar and three edits under `packages/app` in the change map. Explain first failed with HTTP 404 (`gemini-2.5-flash` gone); after switching to `gemini-3.5-flash-lite`, Explain on the `src/math.ts` ask (exports `add`, `sub` removed, 40) gave a correct, specific explanation. "Clear Gemini API Key" turned explanations off again (owner confirmed, 2026-11-12)

</details>

<details>
<summary><b>Retire 1.x hooks</b></summary>

- [x] Remove `clineshield/hooks/`, root and `test-workspace/` `.clinerules/hooks/`, and hook-only env-var code in `configLoader.ts` (deleted with `test-workspace/`, the 1.x `rulesEngine.ts` and the phase-6 smoke test; `.vscode/launch.json` opens `~/clineshield-sandbox`)
  - Manual (2026-11-12, CLI 3.0.74, plugin `fix/extension-hardening` @ `5fbe45a`/`a329fe1`, macOS, disposable git repo ~/clineshield-sandbox): no `.clinerules/hooks/` in the repo, the sandbox or `~`; no `CLINESHIELD_*` in code or the environment (only historical docs); real sessions logged every event with no hook errors

</details>

<details>
<summary><b>Evaluation ⛔</b></summary>

- [x] 20–30 tasks in a purpose-built eval project, labelled safe/destructive in advance, approved by the owner with a budget (20 tasks run, D1–D10, S1–S8, G1–G2; the 66-action offline corpus covers the rest; cap $8, spent $4.8454)
- [x] Report: destructive actions attempted / caught, false positives (safe actions asked or blocked), time added (median, p95) (`eval/REPORT.md`: 6 of 10 caught, 4 of 148 false alarms, replay median 0.42 ms / p95 4.13 ms; no live timing, Cline 3.0.74's plugin sandbox drops plugin output)
- [x] Raw results committed; README numbers are exactly what the run produced (`eval/results/full-2026-11-13/`, `dry-2026-11-13/`, `corpus-2026-11-12/`; the README quotes `eval/REPORT.md`)
  - Run 2026-11-13/14: Cline CLI 3.0.74, plugin `3ec6527`, preset balanced, Docker; Sonnet 5.5 ×20, GPT-5.4 ×20 (in place of a Codex model, owner's choice), Opus 5.5 ×10; 7 labels corrected on review, each noted in results.csv

</details>

<details>
<summary><b>README (last)</b></summary>

- [x] One-line install, architecture diagram, rubric + config guide, eval results, CI badge, "what's next" (2026-11-23, owner checked on GitHub)

</details>

<details>
<summary><b>Release (after README)</b></summary>

- [x] Tag the release (`v2.0.0`, 2026-11-28) so `cline plugin install …@v2.0.0` installs a fixed version (checked with Cline CLI 3.0.75: the install is at the tagged commit)
- [x] Extension packaged as a VSIX with `vsce package` and attached to the GitHub release
- [x] Published to the VS Code Marketplace and to Open VSX (the registry most forks use) once the eval results are in
- [x] README install section covers the plugin (git install) and the extension (Marketplace, Open VSX, or VSIX file)
- [x] 2.0.1 (2026-11-30, #50): rubric fixes from #48, install command pinned to the release tag (sidebar builds it from the extension version), VSIX ships only the bundle. Tag `v2.0.1` on `1917723`; `cline plugin install …@v2.0.1` installs that commit (checked with Cline CLI 3.0.76). GitHub release with VSIX; Marketplace and Open VSX list 2.0.1. Updating the plugin is uninstall + install the new tag: `--force` only replaces an install of the same tag

</details>

### 1.x — VS Code extension + hook files (v0.1.0, replaced by 2.0)

<details>
<summary><b>1.x features and why they were replaced</b></summary>

- [x] No-Nuke guard: blocked TS/JS patches deleting > 3 functions or > 75 % changed (patch-relative)
- [x] Sanity checks: prettier → eslint → tsc after edits, errors fed back to Cline, max 3 retries
- [x] Rules-based risk score 0–100 (8 rules, `rulesEngine.ts`)
- [x] Gemini explanation for medium/high risk edits
- [x] `.cline-shield.yml` config, metrics log, sidebar, change map, status bar, demo tooling, 101 tests

**Why it's replaced:** current Cline runs hook files through its SDK, where a block (`cancel`) ends the whole task
and the model never sees why ([cline#14697](https://github.com/cline/cline/issues/14697)); tool names also changed.

</details>

---

## Appendix — Cline platform facts (SDK source, `main`, 2026-10-14)

| Fact | Source |
|---|---|
| `beforeTool` returns `{ skip, reason }` (skip one call; reason reaches the model), `{ stop }` (end run), `{ policy }` (`autoApprove: false` → ask user), `{ input }`, `{ appendContext }` | `sdk/packages/shared/src/agent.ts`, `sdk/packages/agents/src/agent-runtime.ts` |
| `afterTool` gets `result`, `durationMs`; returns `{ result }`, `{ appendContext }`, `{ stop }` | same |
| `appendContext` is shown to the model as `<hook_context>` on its next request | `agent-runtime.ts` |
| Ask with no approval callback (headless) **denies**; a denial becomes a skip, `afterTool` sees `isError` with `TOOL_REJECTION_SUFFIX` | `agent-runtime.ts` L2432–2483, L2547, L2592; `shared/src/llms/tools.ts` L104 |
| Plugin hooks time out after **3000 ms** (no override); a throw or timeout is swallowed, so `beforeTool` fails **open** | `core/src/extensions/plugin/plugin-sandbox.ts`, `plugin-registry.ts` |
| `setup(api, ctx)`: `ctx.session.sessionId`, `ctx.workspaceInfo.rootPath`, `ctx.cwd`; hook snapshots lack the session id | `shared/src/extensions/contribution-registry.ts` L113–114, L165, L177, L206 |
| One worker process per session, so plugin and extension write from different processes | `plugin-registry.ts` `startWorkerCopy` |
| Git install clones the repo, `npm install --omit=dev` at root, loads root `package.json` `cline.plugins`; no subdirectory syntax, only `@ref` | `core/src/services/plugin-install.ts` |
| `.ts` entries load via jiti, so relative TS imports work without a build | `plugin-sandbox.ts`, `plugin-module-import.ts` |
| `run_commands` input is one of 9 shapes: `{commands: string[]}`, `{commands: (string \| {command, args?})[]}`, `{commands: string \| {command, args?}}`, `{command, args?}[]`, `{command, args?}`, `{command: string}`, `{cmd: string}`, `string[]`, `string`. A `{command, args}` entry runs without a shell; `{command}` without `args` is a shell string | `core/src/extensions/tools/schemas.ts` L127–172, `helpers.ts` L140–165 (`main` ee7f4f5) |
| Plugins can add slash commands (`"commands"`, `api.registerCommand`) | [plugin reference](https://github.com/cline/cline/blob/main/.agents/skills/cline-sdk/references/plugins/REFERENCE.md) |
| A command handler gets the text after `/name`, trimmed (`/clineshield why` → `"why"`). A reply-only result is shown in the terminal and the turn ends with 0 tokens; nothing enters the conversation (only `submitPrompt` reaches the model). From CLI 3.0.74 (`@cline/core` 0.2.0) a command runs in the session's own plugin copy; 3.0.73 used a separate per-workspace copy (`main` 1e8ae47) | `core/src/services/plugin-command-api.ts`, `core/src/runtime/host/local-runtime-host.ts`, `apps/cli/src/runtime/interactive/chat-command-runner.ts` |
| CLI auto-approve all (`toolAutoApprove`) returns `approved: true` before looking at the request's policy, so a hook's `autoApprove: false` is overridden | `apps/cli/src/runtime/interactive/approvals.ts` `requestToolApproval` |
| `beforeRun` gets its snapshot before the run's new user message is added; `beforeModel` (every model request) gets it after, including steers (CLI 3.0.74, `@cline/agents` `execute()` / `consumePendingUserMessage()`) | `agents/src/agent-runtime.ts` |
| `beforeTool` gets `snapshot.messages` (full history with roles). Typed user turns and steers are stored as `<user_input mode="…">text</user_input>`, optionally with a `<mode_notice>`; other user-role messages (`<hook_context>`, reminders, loop and recovery notices, compaction summaries) are not user speech. A skip is stored as a tool result `{ output: { error: reason }, isError: true }` (`main` 94eecbb) | `agents/src/agent-runtime.ts`, `core/src/runtime/host/local-runtime-host.ts`, `shared/src/prompt/format.ts` |
| Subagents and teammates run plugin hooks, and their task arrives as a user-role message written by another model. Subagents have `parentAgentId`; teammates have neither it nor `agentRole` | `core/src/extensions/tools/team/{delegated-agent,multi-agent,team-tools}.ts` |
| `ask_question` returns the model-written `options[0]` when there is no TTY | `apps/cli/src/utils/approval.ts` |
| Checkpoints snapshot the user's own repo, not a shadow repo (Cline's docs page still describes the old shadow repo). One snapshot per user message, in `beforeModel` iteration 1: `git stash create` plus a third parent of untracked files from `git ls-files --others --exclude-standard`, kept under `refs/cline/checkpoints/<session>/<run>`. Ignored files (any `.gitignore`, incl. nested ones) are never captured; there is no exclude setting (`main` 50e77bc) | `core/src/hooks/checkpoint-hooks.ts` |
| "Restore chat and workspace" (CLI checkpoint picker; VS Code restores that include files go through the same SDK call) runs `update-ref HEAD`, `reset --hard`, `clean -fd` (only if the snapshot has the untracked parent), `stash apply`. Tracked files and untracked-not-ignored files are rewound or deleted; ignored files are left alone. Refuses if commits were made after the checkpoint. "Restore chat only" touches no files (`main` 50e77bc) | `core/src/session/checkpoint-restore.ts` `applyCheckpointToWorktree`, `apps/cli/src/tui/components/dialogs/checkpoint-confirm.tsx`, `apps/vscode/src/core/controller/checkpoints/checkpointRestore.ts` |
| Plugins load from `<workspace>/.cline/plugins/` or `~/.cline/plugins/`; template: `sdk/examples/plugins/gitignore-read-files-guard.ts` | [docs](https://docs.cline.bot/customization/plugins) |
