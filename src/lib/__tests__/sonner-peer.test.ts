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

