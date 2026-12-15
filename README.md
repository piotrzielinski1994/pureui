# pureui

Shared React component library for the `pure*` desktop apps (`purerequest`,
`purequery`, `puredeck`, `pureplayer`). One source of truth for components and design tokens so
every app looks and behaves consistently.

Built with React 19 + TypeScript, Vite (library mode), Tailwind CSS v4, and
Radix-based composed components. Previewed with Storybook.

## Prerequisites

- **Node.js** - version pinned in [.nvmrc](.nvmrc). Run `nvm use` before any npm command.

## Setup

```bash
nvm use
npm install
```

## Commands

| Command | Description |
| --- | --- |
| `npm run storybook` | Run the component workshop in development (http://localhost:6006). |
| `npm run build` | Build the library bundle to `dist/` (ESM `index.js` + `index.d.ts` + `styles/theme.css`). |

## Consuming from an app

Published to the public npm registry as `@pziel/pureui` (see [docs/adr.md](docs/adr.md), ADR-004).

1. Add the dependency from npm:

   ```bash
   npm install @pziel/pureui
   ```

2. Import the design tokens once (e.g. in the app entry CSS/TS):

   ```ts
   import "@pziel/pureui/styles/theme.css";
   ```

   The consuming app must run Tailwind CSS v4 - the library ships utility class names +
   token CSS, not precompiled utilities.

3. Use components:

   ```tsx
   import { Button } from "@pziel/pureui";

   <Button variant="outline">Click</Button>;
   <Button asChild><a href="/x">Go</a></Button>;
   ```

`react`, `react-dom`, `sonner` and `@codemirror/{state,view,search}` are peer dependencies -
the app provides them, so the app and the library share one copy; none is bundled into the library.

## Consuming the shared tooling config

`pureui` also ships the base tooling config the `pure*` apps share, so each app extends
one source instead of copying `biome.json`/`tsconfig*`/`vite`/`vitest` per repo. The JSON
presets use native `extends`; the Vite/Vitest presets are factory functions (raw `.ts`
config under `node_modules` can't be type-stripped, so they ship compiled).

```jsonc
// app biome.json
{ "extends": ["@pziel/pureui/biome"] }

// app tsconfig.json
{ "extends": "@pziel/pureui/tsconfig", "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }

// app tsconfig.node.json
{ "extends": "@pziel/pureui/tsconfig-node" }
```

```ts
// app vite.config.ts
import { createTauriViteConfig } from "@pziel/pureui/vite";

export default createTauriViteConfig({
  appUrl: import.meta.url,
  devPort: 1430,
  hmrPort: 1421,
});
```

```ts
// app vitest.config.ts
import { createVitestConfig } from "@pziel/pureui/vitest";

export default createVitestConfig({ appUrl: import.meta.url });
// overridable: setupFiles, include, inlineDeps
```

`vite`, `vitest`, `@vitejs/plugin-react`, `@tailwindcss/vite` are **optional** peer
dependencies - only apps that import `./vite`/`./vitest` need them installed. `components.json`
is not shareable (shadcn has no `extends`); keep it copied per app.

## Consuming the release workflow

`pureui` also hosts the reusable Tauri release workflow
([.github/workflows/tauri-release.yml](.github/workflows/tauri-release.yml)): a 3-OS
`tauri-action` build into a draft GitHub Release (tags with `-rc`/`-alpha`/`-beta` are
pre-releases), then delta patches from `crates/pure-patchgen` (installed from the tag pinned in
`PATCHGEN_TAG`). An app calls it from its own `workflow_dispatch`:

```yaml
jobs:
  release:
    uses: piotrzielinski1994/pureui/.github/workflows/tauri-release.yml@main
    with:
      tag: ${{ inputs.tag }}
      releaseName: ${{ inputs.releaseName }}
      use-mise: true                            # optional: Node from mise.toml, not .nvmrc
      prebuild-script: scripts/ci-prebuild.sh   # optional: called with runner.os
      legacy-delta-keys: true                   # optional: also write the legacy target/file delta keys
    secrets: inherit
```

Run the patch generator's tests with `cargo test` inside `crates/pure-patchgen`.

## Consuming the publish workflows

[.github/workflows/tauri-publish-cask.yml](.github/workflows/tauri-publish-cask.yml) writes the
Homebrew cask for the release's universal `.dmg` into `piotrzielinski1994/homebrew-tap` (needs the
`TAP_DEPLOY_KEY` secret). [.github/workflows/tauri-publish-winget.yml](.github/workflows/tauri-publish-winget.yml)
submits the `_x64-setup.exe` manifest to `winget-pkgs` (needs the `WINGET_TOKEN` secret). An app
calls each from a workflow on `release: published` + `workflow_dispatch` (`tag` input):

```yaml
on:
  release:
    types: [published]
  workflow_dispatch:
    inputs:
      tag:
        required: true

jobs:
  publish-cask:
    uses: piotrzielinski1994/pureui/.github/workflows/tauri-publish-cask.yml@main
    with:
      tag: ${{ github.event.release.tag_name || inputs.tag }}
      app: purequery
      description: Minimal, keyboard-driven desktop database client
    secrets: inherit
```

```yaml
on:
  release:
    types: [published]
  workflow_dispatch:
    inputs:
      tag:
        required: true

jobs:
  publish-winget:
    uses: piotrzielinski1994/pureui/.github/workflows/tauri-publish-winget.yml@main
    with:
      tag: ${{ github.event.release.tag_name || inputs.tag }}
      identifier: pzielinski.purequery
    secrets: inherit
```

## Consuming the delta-updater crate

`crates/pure-delta-update` is the Rust half of the in-app delta updater (bsdiff patch of the
cached artifact, sha256 + minisign checks, full-download fallback). It is not part of the npm
package. An app's `src-tauri/Cargo.toml` pins a tag:

```toml
pure-delta-update = { git = "https://github.com/piotrzielinski1994/pureui", tag = "pure-delta-update-v0.1.0" }
```

and keeps two thin commands:

```rust
const UPDATER: pure_delta_update::UpdaterConfig =
    pure_delta_update::UpdaterConfig::new("myapp-updater", "update: ");

#[tauri::command]
pub async fn update_check(app: tauri::AppHandle) -> Result<Option<pure_delta_update::UpdateSummary>, String> {
    pure_delta_update::check(&app, &UPDATER).await
}

#[tauri::command]
pub async fn update_install(app: tauri::AppHandle) -> Result<(), String> {
    pure_delta_update::install(&app, &UPDATER).await
}
```

Run its tests with `cargo test` inside `crates/pure-delta-update`.

## Consuming the logging crate

`crates/pure-logging` owns the per-launch log file (`<app>-YYYYMMDDHHMMSS.log`), the
`tauri-plugin-log` setup and the frontend level mapping. It is not part of the npm package. An
app's `src-tauri/Cargo.toml` pins a tag (and keeps `tauri-plugin-log` as a direct dependency):

```toml
pure-logging = { git = "https://github.com/piotrzielinski1994/pureui", tag = "pure-logging-v0.1.0" }
```

and keeps a config const plus two thin wrappers:

```rust
const LOGGING: pure_logging::LogConfig = pure_logging::LogConfig::new("myapp", module_path!());

pub fn init<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    pure_logging::init(app, &LOGGING);
}

#[tauri::command]
pub fn log_message(level: String, message: String) {
    pure_logging::log_message(&LOGGING, &level, &message);
}
```

`.with_debug_targets(&["webview"])` raises extra targets to `Debug`; `.with_format(f)` sets one
line format on all 3 targets (stdout, log file, webview).

Run its tests with `cargo test` inside `crates/pure-logging`.

## Repo layout

```
src/          components, hooks and pure logic (the npm package)
config/       shared biome / tsconfig / vite / vitest presets
crates/       shared Rust crates for the apps' src-tauri and release workflow (not published to npm)
.github/      reusable Tauri release + publish workflows
docs/         design contract, ADRs, learnings, feature specs
```

## Building components

Read [docs/composed-components.md](docs/composed-components.md) and
[docs/design.md](docs/design.md) first. Every component is composed (Radix-style:
compound parts + `asChild`/`Slot`), variants via `cva`, `className` merged via `cn`, no
rounded corners.