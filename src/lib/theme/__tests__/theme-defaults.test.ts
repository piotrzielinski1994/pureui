import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import * as pureui from "@/index";
import {
  APP_TOKENS,
  applyDefaults,
  DEFAULT_THEME_COLORS,
  diffOverrides,
  EDITOR_TOKENS,
} from "@/index";

const repoRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

const APP_TOKEN_NAMES = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "input",
  "ring",
];

const EDITOR_TOKEN_NAMES = [
  "caret",
  "selection",
  "gutter",
  "keyword",
  "string",
  "number",
  "property",
  "comment",
  "invalid",
];

const MODES = ["light", "dark"] as const;

function normalize(value: string | undefined): string | undefined {
  return value?.replace(/\s+/g, " ").trim();
}

const themeCss = readFileSync(
  resolve(repoRoot, "src/styles/theme.css"),
  "utf8",
);

function cssBlock(selector: string): string {
  const match = themeCss.match(
    new RegExp(`(?:^|\\n)${selector}\\s*\\{([^}]*)\\}`),
  );
  if (!match) {
    throw new Error(`theme.css has no ${selector} block`);
  }
  return match[1];
}

function cssVar(mode: "light" | "dark", token: string): string | undefined {
  const block = cssBlock(mode === "light" ? ":root" : "\\.dark");
  return normalize(block.match(new RegExp(`--${token}:\\s*([^;]+);`))?.[1]);
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === "__tests__" ? [] : sourceFiles(path);
    }
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("theme token catalog (R5 AC-001)", () => {
  // behavior: TC-001
  it("should list the 18 app tokens and the 9 editor tokens in app order if the catalog is imported", () => {
    expect([...APP_TOKENS]).toEqual(APP_TOKEN_NAMES);
    expect([...EDITOR_TOKENS]).toEqual(EDITOR_TOKEN_NAMES);
  });
});

describe("DEFAULT_THEME_COLORS shape (R5 AC-002)", () => {
  // behavior: TC-002
  it("should hold every app and editor token as an oklch value in both modes if the defaults are imported", () => {
    for (const mode of MODES) {
      const { tokens, editor } = DEFAULT_THEME_COLORS[mode];
      expect(Object.keys(tokens).sort()).toEqual([...APP_TOKEN_NAMES].sort());
      expect(Object.keys(editor).sort()).toEqual(
        [...EDITOR_TOKEN_NAMES].sort(),
      );
      for (const value of [
        ...Object.values(tokens),
        ...Object.values(editor),
      ]) {
        expect(value).toMatch(/^oklch\(/);
      }
    }
  });
});

describe("DEFAULT_THEME_COLORS mirrors theme.css (R5 AC-003)", () => {
  const cases = MODES.flatMap((mode) =>
    APP_TOKEN_NAMES.map((token) => ({ mode, token })),
  );

  // behavior: TC-004
  it.each(cases)(
    "should equal the theme.css --$token value if the $mode default is read",
    ({ mode, token }) => {
      const tokens = DEFAULT_THEME_COLORS[mode].tokens as Record<
        string,
        string
      >;

      expect(cssVar(mode, token)).toBeDefined();
      expect(normalize(tokens[token])).toBe(cssVar(mode, token));
    },
  );

  // behavior: TC-005
  it("should keep the alpha of the dark border and input if both sources are read", () => {
    expect(DEFAULT_THEME_COLORS.dark.tokens.border).toBe("oklch(1 0 0 / 10%)");
    expect(DEFAULT_THEME_COLORS.dark.tokens.input).toBe("oklch(1 0 0 / 15%)");
    expect(cssVar("dark", "border")).toBe("oklch(1 0 0 / 10%)");
    expect(cssVar("dark", "input")).toBe("oklch(1 0 0 / 15%)");
  });
});

describe("DEFAULT_THEME_COLORS with the theme machinery (R5 AC-004)", () => {
  // behavior: TC-006
  it("should fill every token from the defaults and diff to nothing if passed to applyDefaults and diffOverrides", () => {
    const empty = {
      light: { tokens: {}, editor: {} },
      dark: { tokens: {}, editor: {} },
    };

    const effective = applyDefaults(empty, DEFAULT_THEME_COLORS);
    const diff = diffOverrides(
      DEFAULT_THEME_COLORS,
      DEFAULT_THEME_COLORS,
      APP_TOKENS,
      EDITOR_TOKENS,
    );

    for (const mode of MODES) {
      expect(Object.keys(effective[mode].tokens)).toHaveLength(18);
      expect(Object.keys(effective[mode].editor)).toHaveLength(9);
      expect(effective[mode]).toEqual(DEFAULT_THEME_COLORS[mode]);
      expect(diff[mode]).toEqual({ tokens: {}, editor: {} });
    }
  });

  // behavior: TC-007
  it("should export the catalog and the defaults if the package index is imported", () => {
    expect(pureui.APP_TOKENS).toBeDefined();
    expect(pureui.EDITOR_TOKENS).toBeDefined();
    expect(pureui.DEFAULT_THEME_COLORS).toBeDefined();
  });
});

describe("theme defaults docs (R5 AC-005)", () => {
  // behavior: TC-008
  it("should drop the no-catalog claims and name theme-defaults.ts beside theme.css if docs and sources are read", () => {
    const stale = sourceFiles(resolve(repoRoot, "src")).filter((path) =>
      /carries no catalog|no fixed catalog/.test(readFileSync(path, "utf8")),
    );
    const claude = readFileSync(resolve(repoRoot, "CLAUDE.md"), "utf8");
    const uiSection = claude
      .split(/\n## /)
      .find((section) => section.startsWith("UI / design"));

    expect(stale).toEqual([]);
    expect(uiSection).toContain("theme-defaults.ts");
    expect(uiSection).toContain("theme.css");
  });
});
