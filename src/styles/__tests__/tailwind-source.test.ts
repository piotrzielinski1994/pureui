import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import { beforeAll, describe, expect, it } from "vitest";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const sourceThemeCss = resolve(repoRoot, "src/styles/theme.css");
const distThemeCss = resolve(repoRoot, "dist/styles/theme.css");
const distIndex = resolve(repoRoot, "dist/index.js");

const SOURCE_DIRECTIVE_RE = /@source\b[^\n]*/g;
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

function readCss(path: string): string {
  return readFileSync(path, "utf8");
}

function countSourceDirectives(css: string): number {
  return [...css.matchAll(SOURCE_DIRECTIVE_RE)].length;
}

function extractSourcePath(css: string): string | undefined {
  return css.match(SOURCE_PATH_RE)?.[1];
}

function candidatesFromShippedSource(themeCssPath: string): string[] {
  const path = extractSourcePath(readCss(themeCssPath));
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

describe("theme.css @source directive (source file)", () => {
  it("should declare the @source directive exactly once if theme.css ships pureui's own component utilities", () => {
    expect(countSourceDirectives(readCss(sourceThemeCss))).toBe(1);
  });

  it("should point the single @source at '../index.js' if the directive is relative to theme.css's own dir", () => {
    expect(extractSourcePath(readCss(sourceThemeCss))).toBe("../index.js");
  });
});

describe("built dist/styles/theme.css", () => {
  beforeAll(() => {
    execSync("npm run build", { cwd: repoRoot, stdio: "pipe" });
  }, 180000);

  it("should exist beside a sibling dist/index.js if npm run build ran the copyThemeCss plugin", () => {
    expect(existsSync(distThemeCss)).toBe(true);
    expect(existsSync(distIndex)).toBe(true);
  });

  it("should carry the identical single @source '../index.js' line if copyThemeCss copied it verbatim", () => {
    const distCss = readCss(distThemeCss);

    expect(countSourceDirectives(distCss)).toBe(1);
    expect(extractSourcePath(distCss)).toBe("../index.js");
    expect(distCss).toContain('@source "../index.js";');
  });

  it("should resolve the shipped @source to a target whose candidates include the pureui-only utilities if a consumer scans it", () => {
    const candidates = candidatesFromShippedSource(distThemeCss);

    for (const utility of PUREUI_ONLY_UTILITIES) {
      expect(candidates).toContain(utility);
    }
  });
});

describe("theme.css @source is a harmless no-op for pureui's own build (AC-004)", () => {
  it("should resolve the source-file @source to the absent src/index.js if pureui itself imports theme.css", () => {
    const path = extractSourcePath(readCss(sourceThemeCss));

    expect(path).toBe("../index.js");
    const resolved = resolve(dirname(sourceThemeCss), path ?? "");
    expect(resolved).toBe(resolve(repoRoot, "src/index.js"));
    expect(existsSync(resolved)).toBe(false);
  });

  it("should compile theme.css without a missing-source error if the @source points at the absent src/index.js", async () => {
    const css = readCss(sourceThemeCss);
    expect(extractSourcePath(css)).toBe("../index.js");

    const compiled = await compile(css, {
      base: dirname(sourceThemeCss),
      onDependency: () => {},
    });

    expect(typeof compiled.build([])).toBe("string");
  });
});
