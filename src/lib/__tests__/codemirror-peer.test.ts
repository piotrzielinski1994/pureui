import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const distIndex = resolve(repoRoot, "dist/index.js");

function read(path: string): string {
  return readFileSync(resolve(repoRoot, path), "utf8");
}

type PackageJson = {
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

const CODEMIRROR = [
  "@codemirror/search",
  "@codemirror/state",
  "@codemirror/view",
];

describe("CodeMirror packaging (R1 AC-013)", () => {
  // behavior: TC-022 (package.json half)
  it("should list the CodeMirror packages as ^6.0.0 peer dependencies and as dev dependencies if the manifest is read", () => {
    const pkg = JSON.parse(read("package.json")) as PackageJson;

    for (const name of CODEMIRROR) {
      expect(pkg.peerDependencies?.[name]).toBe("^6.0.0");
      expect(pkg.devDependencies?.[name]).toBeDefined();
    }
  });

  // behavior: TC-022 (dist half, needs npm run build first)
  it.skipIf(!existsSync(distIndex))(
    "should import CodeMirror and react-dom/client from dist without bundling their source if the lib build ran",
    () => {
      const bundle = readFileSync(distIndex, "utf8");

      expect(bundle).toMatch(/from\s*["']@codemirror\/search["']/);
      expect(bundle).toMatch(/from\s*["']react-dom\/client["']/);
      expect(bundle).not.toMatch(/class SearchQuery\b/);
    },
  );
});

describe("shared workspace docs (R1 AC-014)", () => {
  // behavior: TC-023
  it("should name the shared tree, reconcile and editor find modules in CLAUDE.md and record the CodeMirror peer ADR if the docs are read", () => {
    const claude = read("CLAUDE.md");
    const adr = read("docs/adr.md");

    expect(claude).toMatch(/editorFind/);
    expect(claude).toMatch(/planReconcile/);
    expect(claude).toMatch(/TreeDndProvider/);
    expect(adr).toMatch(/^## ADR-\d+:.*CodeMirror/m);
    expect(adr).toMatch(/peer/i);
  });
});
