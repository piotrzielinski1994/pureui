# Architecture Decision Records

Append-only. Only significant, costly-to-reverse, or contested decisions.

## ADR-001: Defer publish/registry wiring

**Context:** Package is named `@pzielinski/pureui`, but the git remote owner is
`piotrzielinski1994`. GitHub Packages forces the npm scope to equal the repo owner
(`@piotrzielinski1994`), so the chosen scope cannot publish there as-is. Resolving the
publish identity (rename scope, use a different registry, or public npm) is its own
decision with trade-offs.

**Decision:** Bootstrap ships a buildable `dist/` with correct `exports`, `types`, and
`peerDependencies`, but does NOT wire a registry or publish step. Consuming apps link
via `file:`/git in the meantime.

**Why:** Unblocks component extraction now without prematurely locking the publish
identity. Registry wiring lands in its own feature once the scope question is settled.

## ADR-002: Vite library mode + vite-plugin-dts (not tsup)

**Context:** A React component library needs an ESM build + `.d.ts` emission. Options:
Vite library mode, tsup (esbuild), or raw `tsc`.

**Decision:** Use Vite library mode (`build.lib`) with `vite-plugin-dts`.

**Why:** Storybook's `@storybook/react-vite` already pulls Vite in, and the sibling apps
are all Vite - one build tool, one config surface, no second bundler. Extracted
components need no re-tooling. `react`/`react-dom`/`react/jsx-runtime` are marked
`external` so React is never bundled into the library.

## ADR-003: Pin TypeScript to 5.9 (not 7.x)

**Context:** `typescript@7` (the native rewrite) is the `latest` tag, but
`typescript-eslint@8` declares a peer range of `>=4.8.4 <6.1.0`. Installing TS 7 breaks
linting.

**Decision:** Pin `typescript` to `~5.9.3` (the newest TS the linter supports).

**Why:** Keeps `npm run lint` working. Revisit when typescript-eslint ships TS 7 support.

## ADR-004: Publish to public npm under the `@pziel` org

**Context:** ADR-001 deferred publishing because `@pzielinski` was not an owned scope.
The npm username scope is `@piotr.zielinski.1994` (ugly), and creating an org named
`pzielinski` was blocked. A free public npm org `pziel` was created instead.

**Decision:** Rename the package to `@pziel/pureui` and publish it to the **public** npm
registry (`publishConfig.access = "public"`, `private` removed). This supersedes the
"deferred" state of ADR-001.

**Why:** Public scoped packages under a free org cost nothing, give a clean import name
(`@pziel/pureui`), and let the sibling apps depend on a versioned registry package
instead of a `file:`/git link. GitHub Packages was rejected because it forces the scope
to the repo owner (`@piotrzielinski1994`) and requires an auth `.npmrc` in every
consumer.

## ADR-005: Ship shared tooling config from `@pziel/pureui` (not a separate `@pziel/config`)

**Context:** The 6 `pure*` repos are independent git repos (no monorepo). Their
`biome.json`/`tsconfig*`/`vite.config.ts`/`vitest.config.ts` are hand-copied and have
drifted. Two ways to centralize: a dedicated `@pziel/config` package, or add config export
subpaths to the existing `@pziel/pureui` component library.

**Decision:** Ship the base presets from `@pziel/pureui` via new export subpaths
(`./biome`, `./tsconfig`, `./tsconfig-node`, `./vite`, `./vitest`). Apps `extends` the JSON
presets and `import` the Vite/Vitest factory functions. `components.json` is left copied per
app (shadcn has no `extends`). `puredevtools` (browser-extension: crx, node test env,
coverage thresholds) does not share the 4-Tauri-app invariant and keeps its own config.

**Why:** One package to publish and version instead of standing up a second repo + publish
pipeline for a small personal app set. The accepted cost is mixing app-build tooling into a
component library; the `vite`/`vitest` peer deps are marked optional so component-only
consumers are unaffected. A separate `@pziel/config` stays the escape hatch if the config
surface outgrows the library.

## ADR-006: Host the shared Rust delta-updater crate in this repo (`crates/pure-delta-update`)

**Context:** All four Tauri apps carried a copy of `src-tauri/src/delta_update.rs` (bsdiff
patch of the cached artifact, sha256 + minisign checks, full-download fallback) that drifted in
log format, client setup and, for pureplayer, the `deltas.json` schema. The apps are
separate git repos; a crates.io publish would need a new account and pipeline.

**Decision:** Keep the crate in `crates/pure-delta-update` here and let apps consume it as a git
dependency pinned to a `pure-delta-update-vX.Y.Z` tag. The crate holds the pure helpers and the
command logic, generic over the Tauri `Runtime` and parameterised by `UpdaterConfig` (user agent,
log prefix, timeouts); each app keeps two thin `#[tauri::command]` wrappers. The npm package
stays `files: ["dist"]`, so the crate never ships to npm.

**Why:** One repo already owns the shared release workflow and the TS updater flow, so the Rust
half of the same feature lives beside them. A tag pin gives reproducible app builds without a
registry. The accepted cost is a Rust toolchain dependency for anyone touching `crates/`.

## ADR-007: pureui owns the `Toaster`; `sonner` is a peer dependency

**Context:** The apps shipped two toast systems: `purequery`/`purerequest` used `sonner` through
identical app `Toaster` copies, `puredeck`/`pureplayer` a hand-rolled `ToastProvider`. Look,
position, duration and the update-toast steps differed per app, and pureui kept two update toast
sinks. pureui imported no toast library.

**Decision:** pureui ships one `Toaster` (sonner, square, theme-token colours, pureui theme mode,
safe-area offsets) and one update toast sink, `createSonnerUpdateToastSink`.
`createHandleUpdateToastSink` is removed. `sonner` is a `peerDependency` and `external` in the lib
build; apps keep a direct `sonner` dependency and import `toast` from it.

**Why:** sonner keeps its toast state in a module singleton, so the app's `toast` and the pureui
`Toaster` must resolve the same copy; bundling sonner into `dist` would split them and show no
toasts. One owner gives one look in every app. The accepted cost is a new peer dependency and a
breaking export removal in `0.22.0`.

## ADR-008: CodeMirror is a pureui peer dependency, `editorFind` ships in the main entry

**Context:** `purequery` and `purerequest` kept near-identical copies of the CodeMirror find panel
(`editorFind`) that hosts the find bar. Moving it to pureui makes pureui import
`@codemirror/search`, `@codemirror/state` and `@codemirror/view`. CodeMirror breaks when an app
loads two copies of `@codemirror/state` ("Unrecognized extension value"). The alternative was a
separate subpath entry (`@pziel/pureui/codemirror`) so apps without an editor skip CodeMirror.

**Decision:** The three packages are `peerDependencies` (`^6.0.0`) and `devDependencies` of
pureui and `external` in the lib build (with `react-dom/client`, which `editorFind` uses to mount
the `FindBar`). `editorFind` ships in the main entry.

**Why:** All four apps already install CodeMirror 6, so the peer adds no new install and keeps one
CodeMirror instance per app; bundling it would duplicate `@codemirror/state`. A subpath entry adds
exports and build config for no consumer gain. The accepted cost is that every consumer must install
the three CodeMirror packages.

## ADR-009: Host the shared Rust logging crate in this repo (`crates/pure-logging`)

**Context:** All four Tauri apps carried a copy of `src-tauri/src/logging.rs` (per-launch log file
name, `tauri-plugin-log` setup, frontend level mapping); a fix in one did not reach the others.
They differ only in app name, extra `Debug` targets (`pureplayer`: `webview`) and a line format
(`purequery`: redaction).

**Decision:** A second crate under `crates/` (ADR-006 pattern), released by its own
`pure-logging-vX.Y.Z` tag. It exposes plain functions (`init`, `log_message`, `log_level`,
`launch_log_name`) parameterised by a `const` `LogConfig`; apps keep the const, a thin `init`
and the `#[tauri::command] log_message` wrapper. `LogConfig.target` is the app's
`module_path!()`, and the crate logs with `target: config.target`.

**Why:** The `[<target>]` part of every line and the `level_for("<app>_lib")` `Debug` filter
depend on the record target; a record emitted under `pure_logging` would change the line text
and drop frontend `debug` lines. A Tauri plugin wrapper or a returned `Builder` were rejected:
the first adds a second plugin name, the second leaves the error and starting-line code copied in
each app. The accepted cost is a second git dependency on this repo per app.

## ADR-010: Host the delta patch generator in this repo (`crates/pure-patchgen`), pinned by tag in `tauri-release.yml`

**Context:** Each app carried a copy of `src-tauri/patchgen`, the CLI that the `deltas` job of
`tauri-release.yml` ran to write the bsdiff patches and `deltas.json`. The 4 copies had drifted:
`pureplayer` also wrote the legacy `target`/`file` keys its `<= 0.3.4` clients read, and the
tests differed per app.

**Decision:** A third crate under `crates/` (ADR-006 pattern), bin-only, binary `pure-patchgen`,
released by its own `pure-patchgen-vX.Y.Z` tag. `tauri-release.yml` installs it with
`cargo install --git ... --tag "$PATCHGEN_TAG" --locked pure-patchgen` (tag pinned in the job
`env`) and runs it. The legacy keys sit behind the `--legacy-keys` flag, turned on by the
`legacy-delta-keys` workflow input that only `pureplayer` passes.

**Why:** The workflow is owned here, so the pin lives in one place instead of 4 callers, and a schema
change lands in one crate. A checkout of this repo + `cargo run` was rejected: it adds a checkout and
ties each run to `@main` code, not a tag. A free-form args input was rejected: one boolean flag is
typed and self-documenting. The accepted cost is about one minute of `cargo install` per release with
a base, and a `PATCHGEN_TAG` bump for every crate fix.

## ADR-011: Publish to npm from GitHub Actions with trusted publishing

**Context:** `npm publish` ran on the maintainer's Windows machine with a token in `.npmrc`. The
token expired (`401 Unauthorized` on `npm whoami`), and the agent shell cannot publish (`EOTP`),
so every release needed a manual login.

**Decision:** [npm-publish.yml](../.github/workflows/npm-publish.yml) runs on a push to `main` that
changes `package.json` (and on `workflow_dispatch`), skips when the version is already on npm, else
runs `npm ci`, `npm test` and `npm publish` authenticated by GitHub OIDC (`id-token: write`).
The package's trusted publisher on npmjs.com names this repo and `npm-publish.yml`.

**Why:** No long-lived token to expire or leak, and npm adds provenance on its own. A tag trigger was
rejected: npm releases here never had git tags, a version bump in `package.json` is the release.
