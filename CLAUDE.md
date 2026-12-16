# pureui

Briefing for Claude Code. Read [README.md](README.md) first - setup, commands, repo layout. This file lists conventions and non-obvious bits not visible from individual files.

## What this is

A shared React component library consumed by the `pure*` apps (`purerequest`,
`purequery`, `puredeck`, `pureplayer`) to keep one consistent design. It builds to `dist/` (ESM +
`.d.ts`), ships design tokens, and is previewed in Storybook. It is NOT an app - no
routes, no Tauri, no runtime. The one exception is `crates/`, which holds the shared Rust crates
(`pure-delta-update`, `pure-logging`) the apps' `src-tauri` consume as git dependencies (ADR-006, ADR-009),
plus `pure-patchgen`, the delta patch CLI that `tauri-release.yml` installs and runs (ADR-010).

## Shell: this is a Windows checkout

Check where the repo lives before running anything. A path under `/mnt/c/...` (plus `$OS_TYPE=windows`) means the toolchain - Node, npm, cargo - is the Windows one. Run every command except `git` through PowerShell, never WSL bash: WSL tools on `/mnt/c` cross the slow WSL-Windows filesystem bridge. Single-quote the `-Command` text (in double quotes bash expands `$env` to nothing); `powershell.exe` starts in the current repo dir:

```bash
powershell.exe -NoProfile -Command '$env:PATH="$env:LOCALAPPDATA\mise\shims;"+$env:PATH; npm test'
```

A WSL `npm` run also puts Linux binaries in `node_modules` and breaks the Windows tree.

## Communication

- Keep replies short. No filler, no pleasantries, no recap of the user's message.
- Status updates fit in one or two sentences.

## Components (the core rule)

- **Every component is composed - Radix-style.** Compound parts + context, `asChild`/`Slot` for polymorphism, `cva` variants, `className` merged last via `cn`. This is mandatory and detailed in [docs/composed-components.md](docs/composed-components.md). Read it before building any component.
- **Panes (tmux-like splits) are shared here, apps keep only their context glue.** Pure state + ops generic over a per-pane app state `S` in [src/lib/workspace/panes.ts](src/lib/workspace/panes.ts); `PaneSplit` / `PaneLayoutView` / `Pane` + `usePane` / `useIsPaneFocused` / `useIsPaneDimmed` in [src/components/panes/panes.tsx](src/components/panes/panes.tsx); `PANE_SHORTCUT_ACTIONS` + `runPaneAction` (moves DOM focus via `focusPaneElement`) in [src/lib/workspace/pane-actions.ts](src/lib/workspace/pane-actions.ts). Apps spread `PANE_SHORTCUT_ACTIONS` into their registry and implement `PaneActionApi`, so ids, defaults and behaviour stay identical. When a feature is not app-specific, build it here first, then consume it in the apps.
- **Workspace tree, file port and editor primitives are shared here; apps keep node types, reconcile rules, Tauri I/O and kind colours.** Tree ops generic over `N extends TreeNodeLike` (a `kind: "folder"` node holds `children: N[]`, narrow with `isTreeFolder`, never `node.kind === "folder"`) in [src/lib/workspace/](src/lib/workspace/) `tree-edit.ts` / `tree-locate.ts` (drop projection, `ROOT_ZONE_ID`, empty-zone ids) / `tree-move.ts` / `tree-select.ts`; the `WorkspaceFs` port (`workspace-fs.ts`), `planReconcile(current, next, rules)` (`reconcile.ts`, `ReconcileRules` = the app's `managedFile` regex + `dotenv` policy `tree-owned`/`user-owned`) and `createInMemoryWorkspaceFs`; `createDialogFolderPicker(open)` takes the app's `@tauri-apps/plugin-dialog` `open`. `TreeDndProvider` / `TreeNavProvider` + `openContextMenuOnKey(event, bindings, onOpen?)` in [src/components/tree/](src/components/tree/); composed `FindBar` + `editorFind(openKey, { onOpen })` (CodeMirror panel `cm-pureui-find`, CodeMirror is a peer, ADR-008) in [src/components/find-bar/](src/components/find-bar/); `TokenSuggestions` parts and the square `HoverCard`. App log lines go through the `onOpen` hooks; pureui never logs.
- **Reach for a shadcn/Radix primitive first** (`npx shadcn add <name>`, config in [components.json](components.json)); strip its `rounded-*`.

## UI / design

- Read [docs/design.md](docs/design.md) before any UI change - the shared visual contract (mirrored in the sibling app repos). Key rule: **no rounded corners anywhere** (`--radius` and every `--radius-*` pinned to `0rem` in [src/styles/theme.css](src/styles/theme.css)); never raise them or add `rounded-*`.
- Tokens live in [src/styles/theme.css](src/styles/theme.css) and are the consistency anchor - always theme via the CSS tokens (`bg-background`, `text-foreground`, `border-border`, ...), never hard-coded hex, so light/dark and per-app custom themes both work.
- `DEFAULT_THEME_COLORS` in [src/lib/theme/theme-defaults.ts](src/lib/theme/theme-defaults.ts) mirrors the `theme.css` `:root`/`.dark` app-token values (plus the editor hues) as the TS default catalog apps pass to the theme machinery; change `theme.css` and `theme-defaults.ts` together (a test pins all 36 app-token values).

## Build / packaging

- Library build is Vite library mode + `vite-plugin-dts` ([vite.config.ts](vite.config.ts)). `react`/`react-dom`/`react/jsx-runtime` are `external` - never bundle React.
- `dts` `include`/`exclude` keeps `*.stories.*` and `*.test.*` out of the type bundle.
- `theme.css` is copied to `dist/styles/` by the `copyThemeCss` closeBundle plugin (Vite lib mode won't emit it otherwise - see [docs/learnings.md](docs/learnings.md)).
- Published to public npm as `@pziel/pureui` (ADR-004, supersedes ADR-001). Apps depend on a registry version, never a `file:` link or a vendored tarball.
- Release = bump `version` in `package.json`, commit, push to `main`: [npm-publish.yml](.github/workflows/npm-publish.yml) publishes through npm trusted publishing (GitHub OIDC, no npm token, ADR-011) when that version is not on npm yet. Never run `npm publish` locally.
- `crates/pure-delta-update` (ADR-006), `crates/pure-logging` (ADR-009) and `crates/pure-patchgen` (ADR-010) are outside the npm package (`files: ["dist"]`) and outside Vitest (`test.exclude`), tsc (`include` is `src`/`config`) and Biome (their `target/` is gitignored). Test each with `cargo test` in the crate dir (PowerShell on this Windows checkout). Their dependency requirements must resolve to the versions already in the apps' `Cargo.lock` (`reqwest 0.13` with `rustls-no-provider`, the one `tauri-plugin-updater` pulls; `sha2 0.10`, `base64 0.22`; `tauri-plugin-log 2`, `log 0.4`, `chrono 0.4` with only `clock`, `serde 1` with `derive`), so an app never gets a duplicate crate. Release = bump `version` in its `Cargo.toml`, commit, push, then tag `<crate>-vX.Y.Z` (`pure-delta-update-vX.Y.Z`, `pure-logging-vX.Y.Z`) and push the tag; apps pin that tag. `pure-patchgen` is a CI binary run by `tauri-release.yml`, not an app dependency, so the `Cargo.lock` version rule does not apply to it; its release is the tag `pure-patchgen-vX.Y.Z` plus a bump of `PATCHGEN_TAG` in that workflow, which every app picks up through `@main`.
- `pure-logging` logs with `target: config.target`, and apps set `LogConfig.target` to their own `module_path!()`: a record emitted under the crate's own target (`pure_logging`) would fall outside `level_for("<app>_lib")` (frontend `debug` lines dropped) and change the `[<target>]` line text. Its read-back: `init` remembers the launch log path after the plugin registers, and `read_launch_log(&config)` returns that file's last 1,000 records as `LogRecord { message, level }` (level parsed from the `[<LEVEL>]` token, Android lines `info`) and logs one `debug` (count) or `warn` (failure) line.

## Shared app logic (TS)

- The delta-update controller (`createDeltaUpdateController` in [src/lib/updater/delta-controller.ts](src/lib/updater/delta-controller.ts)) logs through an injected `log(level, message)`: messages carry NO area prefix and use `key=value` (the prefix `[update] ` or `update: ` is added by the caller). `createTauriUpdateController(deps)` ([tauri-update-controller.ts](src/lib/updater/tauri-update-controller.ts)) builds the noop/delta controller from injected Tauri functions (`isTauri`/`invoke`/`listen`/`relaunch`, so pureui imports no Tauri), the app `log` facade and a `logPrefix`: it reads the host once, gates `android`/`ios` via `isMobilePlatform(platform)` and writes one `info` pick line (`controller=noop reason=...` or `controller=delta`). Apps keep only the deps pick and log prefix in `src/lib/updater/update-controller-for-env.ts`. The update toast sink ([update-toast-sinks.ts](src/lib/updater/update-toast-sinks.ts)) takes the app's sonner `toast` as a duck-typed parameter and never logs.
- pureui owns the shared `Toaster` ([toaster.tsx](src/components/toaster/toaster.tsx)); `sonner` is a peer dependency and `external` in the lib build, so the app and pureui share one sonner copy (sonner keeps its toast state in a module singleton). Apps import `toast` from their own `sonner` dependency (ADR-007).
- Log-line parsing + search live in [src/lib/logging/](src/lib/logging/). `filterLogLines(lines, query, { kvFields })`: only `level`, `message` and the listed kv keys are search fields; any other `key:value` token is a bare substring on the raw line. Each app passes the kv keys its own backend emits.
- The log viewer is the composed `LogsPanel` ([src/components/logs-panel/](src/components/logs-panel/)): `LogsPanel` root (no DOM; `lines`, `kvFields`, `onClear`, owns the search query) + `LogsPanelSearch` / `LogsPanelList` / `LogsPanelClear` parts. The stream is a port: `LogStream`, `createNoopLogStream`, `createPluginLogStream(attachLogger, readHistory?)` (the app passes `@tauri-apps/plugin-log`'s `attachLogger`, so pureui imports no Tauri; with the optional `ReadLogHistory` reader - the app's `read_launch_log` command over the crate's `read_launch_log` - the stream attaches first, holds live records, replays the launch log, then flushes the held records without the overlap and drops the live copies of history records that arrive after the read) and `useLogStream(stream, onLine)` in [src/lib/logging/](src/lib/logging/). Apps keep only their `kvFields`, the container, the log-lines state and the `isTauri()` stream pick.
- The app log facade lives here: `createAppLog(sink, { redact? })` ([app-log.ts](src/lib/logging/app-log.ts)) returns `{ log, logError, logOutcome }` (5 levels; Tauri host check per write, console fallback with `trace` -> `console.debug`, sink failures swallowed, `redact` once per line) over the `LogSink` port, with the sinks `createInvokeLogSink(invoke)` (`log_message` command) and `createPluginLogSink(writers)` (`@tauri-apps/plugin-log` writers) in [log-sink.ts](src/lib/tauri/log-sink.ts), both over injected functions so pureui imports no Tauri. Apps keep only the sink pick (and `redact`) in their `src/lib/logging/log.ts`.

## Features

- Each feature lives in `docs/features/<timestamp>-<slug>/` with `spec.md` (what/why) + `plan.md` (how). `<timestamp>` = `YYYYMMDDHHMMSS`.
- Branch name matches the feature folder name exactly.

## Architectural Decisions

- Log significant, costly-to-reverse, or contested decisions to [docs/adr.md](docs/adr.md). Not routine config.

## Learning from conversation

- Append project-specific gotchas / conventions to [docs/learnings.md](docs/learnings.md). **Every root-caused bug is a learning** - record symptom, root cause, fix, wrong turns, in the same turn as the fix, without being asked.

## Before committing

- Check whether the change drifts [README.md](README.md) or this file (new script, renamed module, new convention, removed reference) and update in the same change. Each fact lives in exactly one place: README = human onboarding (what it is, setup, commands, layout) - no agent-facing internals; CLAUDE.md = agent working rules (conventions, gotchas, build/architecture internals, invariants).

## TDD

Red-green-refactor. Frontend tests -> `npm test` (Vitest). Don't skip red - a test never seen failing is one you can't trust. Get to green before refactoring.
