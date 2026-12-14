import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function read(path: string): string {
  return readFileSync(resolve(repoRoot, path), "utf8");
}

type PackageJson = {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

describe("sonner packaging (F1 AC-005)", () => {
  // behavior: TC-007 (package.json half)
  it("should list sonner as a peer dependency and not as a dependency if the package manifest is read", () => {
    const pkg = JSON.parse(read("package.json")) as PackageJson;

    expect(pkg.peerDependencies?.sonner).toBeDefined();
    expect(pkg.dependencies?.sonner).toBeUndefined();
  });
});

describe("toast docs (F1 AC-008)", () => {
  // behavior: TC-012
  it("should name the shared Toaster and the sonner peer dependency if the docs are read", () => {
    const claude = read("CLAUDE.md");
    const themeContext = read("src/components/theme/theme-context.tsx")
      .replace(/\s*\/\/\s*/g, " ")
      .replace(/\s+/g, " ");

    expect(claude).not.toMatch(/imports no toast library/);
    expect(claude).toMatch(/\bToaster\b/);
    expect(claude).toMatch(/sonner[^\n]*peer|peer[^\n]*sonner/i);
    expect(themeContext).not.toMatch(/is NOT a pureui dependency/i);
  });
});
