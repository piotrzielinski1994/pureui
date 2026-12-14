import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Scanner } from "@tailwindcss/oxide";
import { beforeAll, describe, expect, it } from "vitest";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const distThemeCss = resolve(repoRoot, "dist/styles/theme.css");

const SOURCE_PATH_RE = /@source\s+"([^"]+)"\s*;/;

const PUREUI_ONLY_UTILITIES = [
  "top-[50%]",
  "left-[50%]",
  "translate-x-[-50%]",
  "translate-y-[-50%]",
  "bg-foreground/20",
  "min-w-[10rem]",
  "after:opacity-0",
];

function candidatesFromShippedSource(themeCssPath: string): string[] {
  const path = readFileSync(themeCssPath, "utf8").match(SOURCE_PATH_RE)?.[1];
  if (!path) {
    return [];
  }
  const resolved = resolve(dirname(themeCssPath), path);
  const scanner = new Scanner({
    sources: [
      { base: dirname(resolved), pattern: basename(resolved), negated: false },
    ],
  });
  return scanner.scan();
}

describe("built dist/styles/theme.css", () => {
  beforeAll(() => {
    execSync("npx vite build", { cwd: repoRoot, stdio: "pipe" });
  }, 180000);

  it("should resolve the shipped @source to a target whose candidates include the pureui-only utilities if a consumer scans it", () => {
    const candidates = candidatesFromShippedSource(distThemeCss);

    for (const utility of PUREUI_ONLY_UTILITIES) {
      expect(candidates).toContain(utility);
    }
  });

  // behavior: F1 AC-005 / TC-007 (dist half)
  it("should import sonner from the consumer instead of bundling it if the library is built", () => {
    const distIndex = readFileSync(resolve(repoRoot, "dist/index.js"), "utf8");

    expect(distIndex).toMatch(/from\s*["']sonner["']/);
    expect(distIndex).not.toContain("--toast-icon-margin-start");
  });
});
