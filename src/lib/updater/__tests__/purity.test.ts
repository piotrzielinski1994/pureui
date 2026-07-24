import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import * as barrel from "@/index";

// AC-002 (purity) + AC-001 (barrel). pureui must stay toast-lib-free and
// @tauri-apps-free: every native + toast behavior enters through injected
// dependencies. This is a STATIC guard - it reads the actual source tree and
// package.json off disk (like config/__tests__/presets.test.ts) rather than
// trusting a mock. It also asserts the hoisted updater module ships its five
// source files and that the barrel re-exports the public updater API. We assert
// observable facts (files on disk, real import specifiers, real barrel members),
// never implementation internals.

const testDir = dirname(fileURLToPath(import.meta.url));
const srcDir = resolve(testDir, "../../.."); // .../pureui/src
const packageJsonPath = resolve(testDir, "../../../../package.json");

// The five hoisted updater source files (AC-001 / plan File Structure).
const UPDATER_SOURCE_FILES = [
  "lib/updater/update-controller.ts",
  "lib/updater/app-version.ts",
  "lib/updater/show-update-toast.ts",
  "lib/updater/update-checker.tsx",
  "lib/updater/updater-context.tsx",
];

// R16: the three hoisted primitives' 11 public VALUE members that the barrel
// must re-export (AC-001 / TC-001).
const R16_BARREL_MEMBERS = [
  "ScrollArea",
  "ScrollBar",
  "Tabs",
  "TabsList",
  "TabsTrigger",
  "TabsContent",
  "tabsListVariants",
  "ContextMenu",
  "ContextMenuTrigger",
  "ContextMenuContent",
  "ContextMenuItem",
  "ContextMenuSeparator",
];

// R16 AC-002 / TC-002: pureui's pre-R16 declared dependency set. The three new
// primitives use ONLY already-shipped deps (radix-ui + class-variance-authority
// + cn), so R16 must add NO new production/dev/peer dependency name beyond this
// baseline. (Version-string bumps to existing entries are allowed; new keys are
// not.)
const PRE_R16_DEPENDENCY_NAMES = [
  // dependencies
  "@radix-ui/react-dialog",
  "@radix-ui/react-slot",
  "@tanstack/hotkeys",
  "@tanstack/react-hotkeys",
  "class-variance-authority",
  "clsx",
  "cmdk",
  "lucide-react",
  "radix-ui",
  "react-resizable-panels",
  "tailwind-merge",
  // devDependencies
  "@biomejs/biome",
  "@storybook/addon-a11y",
  "@storybook/addon-docs",
  "@storybook/react-vite",
  "@tailwindcss/vite",
  "@testing-library/jest-dom",
  "@testing-library/react",
  "@testing-library/user-event",
  "@types/node",
  "@types/react",
  "@types/react-dom",
  "@typescript/typescript6",
  "@vitejs/plugin-react",
  "@vitest/coverage-v8",
  "jsdom",
  "react",
  "react-dom",
  "storybook",
  "tailwindcss",
  "tw-animate-css",
  "typescript",
  "vite",
  "vite-plugin-dts",
  "vitest",
  // peerDependencies
  "@vitejs/plugin-react",
  "react",
  "react-dom",
  "vite",
  "vitest",
];

// R16 AC-005 / TC-009 + AC-002: the reconciled context-menu module. It must use
// the unified `radix-ui` namespace, NOT the split package puredeck used.
const CONTEXT_MENU_MODULE = "components/context-menu/context-menu.tsx";

// Recursively collect every non-test source module under src (skip test files,
// story files, and the vitest setup dir - those legitimately mention the
// forbidden names in fakes/comments/strings; AC-002 is about production source).
function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "test") continue;
      collectSourceFiles(full, acc);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    if (/\.(test|stories)\.(ts|tsx)$/.test(entry.name)) continue;
    acc.push(full);
  }
  return acc;
}

// Extract every module specifier used in a static/dynamic import, re-export, or
// require call, so we can test each against the forbidden-module patterns.
function importedSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const patterns = [
    /\bfrom\s*["']([^"']+)["']/g, // import ... from "x" / export ... from "x"
    /\bimport\s*["']([^"']+)["']/g, // side-effect import "x"
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g, // dynamic import("x")
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g, // require("x")
  ];
  for (const pattern of patterns) {
    let match: RegExpExecArray | null = pattern.exec(source);
    while (match !== null) {
      specifiers.push(match[1]);
      match = pattern.exec(source);
    }
  }
  return specifiers;
}

const FORBIDDEN = [
  { label: "@tauri-apps/*", test: (s: string) => s.startsWith("@tauri-apps/") },
  {
    label: "sonner",
    test: (s: string) => s === "sonner" || s.startsWith("sonner/"),
  },
];

describe("pureui updater module (AC-001)", () => {
  // AC-001 - behavior: the mechanism is hoisted into pureui as five source files.
  it("should ship the five hoisted updater source files under src/lib/updater", () => {
    const present = collectSourceFiles(srcDir).map((f) =>
      relative(srcDir, f).replace(/\\/g, "/"),
    );

    for (const expected of UPDATER_SOURCE_FILES) {
      expect(present).toContain(expected);
    }
  });
});

describe("pureui purity - no @tauri-apps or toast lib imports (AC-002 / TC-017)", () => {
  // TC-017 - behavior: no production source file imports a forbidden module.
  it("should have no src file importing @tauri-apps/* or a toast library", () => {
    const offenders: string[] = [];

    for (const file of collectSourceFiles(srcDir)) {
      const specifiers = importedSpecifiers(readFileSync(file, "utf8"));
      for (const spec of specifiers) {
        const hit = FORBIDDEN.find((f) => f.test(spec));
        if (hit) {
          offenders.push(`${relative(srcDir, file)} imports ${spec}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  // TC-017 - behavior: package.json declares no @tauri-apps/* or toast-lib dep.
  it("should declare no @tauri-apps/* or toast-lib dependency in package.json", () => {
    const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    const declared = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ];

    const offenders = declared.filter((name) =>
      FORBIDDEN.some((f) => f.test(name)),
    );

    expect(offenders).toEqual([]);
  });
});

describe("pureui barrel exports (AC-001)", () => {
  const api = barrel as Record<string, unknown>;

  // AC-001 - behavior: every updater VALUE symbol is re-exported from the barrel.
  it("should re-export the updater value symbols from @/index", () => {
    expect(typeof api.createUpdateController).toBe("function");
    expect(typeof api.createNoopUpdateController).toBe("function");
    expect(typeof api.createAppVersionGetter).toBe("function");
    expect(typeof api.fallbackAppVersion).toBe("function");
    expect(typeof api.showUpdateToast).toBe("function");
    expect(typeof api.UpdaterProvider).toBe("function");
    expect(typeof api.useUpdater).toBe("function");
    expect(typeof api.UpdateChecker).toBe("function");
  });

  // AC-001 - behavior: the FALLBACK_VERSION sentinel is re-exported from the barrel.
  it("should re-export FALLBACK_VERSION as 'dev' from @/index", () => {
    expect(api.FALLBACK_VERSION).toBe("dev");
  });

  // R19 AC-001 / TC-001 - behavior: the two hoisted browser-default guard
  // functions resolve from the barrel as callable functions.
  it("should re-export installBrowserDefaultGuards as a function from @/index", () => {
    expect(typeof api.installBrowserDefaultGuards).toBe("function");
  });

  // R19 AC-001 / TC-001 - behavior: the reserved-shortcut predicate resolves from the barrel.
  it("should re-export isReservedBrowserShortcut as a function from @/index", () => {
    expect(typeof api.isReservedBrowserShortcut).toBe("function");
  });
});

describe("pureui R16 barrel exports (AC-001 / TC-001)", () => {
  const api = barrel as Record<string, unknown>;

  // AC-001 - behavior: all 11 hoisted-primitive VALUE members resolve from the barrel.
  it("should re-export every R16 primitive member from @/index", () => {
    const missing = R16_BARREL_MEMBERS.filter(
      (name) => api[name] === undefined,
    );
    expect(missing).toEqual([]);
  });

  // AC-004 - behavior: tabsListVariants is a callable cva, the rest are components.
  it("should export tabsListVariants as a callable cva from the barrel", () => {
    expect(typeof api.tabsListVariants).toBe("function");
  });
});

describe("pureui R16 no-new-dependency (AC-002 / TC-002)", () => {
  // AC-002 - behavior: package.json declares no dependency name beyond its
  // pre-R16 set (the three modules only use already-shipped radix-ui +
  // class-variance-authority + cn).
  it("should declare no new dependency name versus the pre-R16 baseline", () => {
    const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    const declared = new Set([
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ]);
    const allowed = new Set(PRE_R16_DEPENDENCY_NAMES);

    const added = [...declared].filter((name) => !allowed.has(name));
    expect(added).toEqual([]);
  });

  // AC-002 - behavior: radix-ui + class-variance-authority stay declared so the
  // three modules resolve without a new dep.
  it("should still declare radix-ui and class-variance-authority as dependencies", () => {
    const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      dependencies?: Record<string, string>;
    };
    const deps = pkg.dependencies ?? {};
    expect(deps["radix-ui"]).toBeDefined();
    expect(deps["class-variance-authority"]).toBeDefined();
  });
});

describe("pureui R16 context-menu unified import (AC-002 + AC-005 / TC-009)", () => {
  // AC-005 - side-effect-contract: the context-menu module imports the primitive
  // via the unified `radix-ui` namespace, never the split package.
  it("should have the context-menu module import from radix-ui, not @radix-ui/react-context-menu", () => {
    const modulePath = resolve(srcDir, CONTEXT_MENU_MODULE);
    const source = readFileSync(modulePath, "utf8");
    const specifiers = importedSpecifiers(source);

    expect(specifiers).toContain("radix-ui");
    expect(specifiers).not.toContain("@radix-ui/react-context-menu");
  });
});

describe("pureui version bump (AC-010 / TC-014)", () => {
  // AC-010 - side-effect contract: the 0.14.0 release this R16 hoist shipped in
  // must never regress. Asserted monotonically (>= 0.14.0) so each later
  // extraction's own minor bump keeps this green; the exact current-version pin
  // lives with whichever ticket owns the latest bump.
  it("should keep the pureui version at or above the 0.14.0 R16 release", () => {
    const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      version?: string;
    };

    const toParts = (v: string): number[] =>
      v.split(".").map((n) => Number.parseInt(n, 10));
    const [maj, min, patch] = toParts(pkg.version ?? "0.0.0");
    const [fMaj, fMin, fPatch] = toParts("0.14.0");
    const atLeastFloor =
      maj > fMaj ||
      (maj === fMaj && min > fMin) ||
      (maj === fMaj && min === fMin && patch >= fPatch);

    expect(atLeastFloor).toBe(true);
  });
});
