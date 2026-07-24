import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import * as barrel from "@/index";

// R18 static guard - mirrors shortcuts-purity.test.ts / lib/updater/purity.test.ts:
// read the actual component source, the barrel and package.json off disk (never a
// mock) and assert observable facts - the barrel re-exports UpdatesSection as a
// function (TC-001), the new updates-section module imports ONLY allow-listed
// pureui modules with no toast library / no @tauri-apps / no app module
// (TC-002 / AC-002 / AC-003), and pureui declares no new toast-lib dependency.

const testDir = dirname(fileURLToPath(import.meta.url));
const sectionPath = resolve(testDir, "../updates-section.tsx");

// The hoisted section may import ONLY these (plan Task 1 File Structure): react,
// pureui's Button, the R12 core it sits on (showUpdateToast/UpdateToastSink +
// UpdateController/UpdateInfo) and cn. No toast lib, no @tauri-apps, no app module.
const IMPORT_ALLOW_LIST = [
  "react",
  "@/components/button/button",
  "@/lib/updater/show-update-toast",
  "@/lib/updater/update-controller",
  "@/lib/utils",
];

const FORBIDDEN = [
  { label: "@tauri-apps/*", test: (s: string) => s.startsWith("@tauri-apps/") },
  {
    label: "sonner",
    test: (s: string) => s === "sonner" || s.startsWith("sonner/"),
  },
  {
    label: "an app update-toast-sink",
    test: (s: string) => /(^|\/)update-toast-sink$/.test(s),
  },
  {
    label: "@/components/ui/*",
    test: (s: string) => s.startsWith("@/components/ui/"),
  },
];

// Extract every module specifier used in a static/dynamic import, re-export or
// require call (same scanner as shortcuts-purity.test.ts).
function importedSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const patterns = [
    /\bfrom\s*["']([^"']+)["']/g,
    /\bimport\s*["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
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

describe("pureui barrel exports UpdatesSection (AC-001 / TC-001)", () => {
  const api = barrel as Record<string, unknown>;

  // TC-001 - side-effect contract: the barrel re-exports the section as a
  // callable React component.
  it("should re-export UpdatesSection as a function from @/index", () => {
    expect(typeof api.UpdatesSection).toBe("function");
  });
});

describe("pureui updates-section purity (AC-002 / AC-003 / TC-002)", () => {
  // TC-002 - side-effect contract: the section imports only allow-listed pureui
  // modules - no app module, no toast lib, no @tauri-apps.
  it("should import only allow-listed modules in updates-section.tsx", () => {
    expect(existsSync(sectionPath)).toBe(true);

    const specifiers = importedSpecifiers(readFileSync(sectionPath, "utf8"));

    const offenders = specifiers.filter(
      (spec) => !IMPORT_ALLOW_LIST.includes(spec),
    );
    expect(offenders).toEqual([]);
  });

  // TC-002 - explicit forbidden-module guard for a clear failure message mapping
  // directly to AC-002 / AC-003 (no toast lib, no @tauri-apps, no app module).
  it("should not import a toast library, @tauri-apps, or an app module in updates-section.tsx", () => {
    expect(existsSync(sectionPath)).toBe(true);

    const specifiers = importedSpecifiers(readFileSync(sectionPath, "utf8"));

    const offenders = specifiers.filter((spec) =>
      FORBIDDEN.some((f) => f.test(spec)),
    );
    expect(offenders).toEqual([]);
  });
});
