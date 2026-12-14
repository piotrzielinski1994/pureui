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

