import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import * as barrel from "@/index";
import type { LogSink, LogSinkLevel } from "@/lib/tauri/log-sink";
import * as logSinkModule from "@/lib/tauri/log-sink";
import { createNoopLogSink } from "@/lib/tauri/log-sink";

// Hoisted log-sink (R17, mirrors R14 folder-picker). Only the `LogSink` port +
// the `createNoopLogSink` fake are hoisted; the concrete `createTauriLogSink`
// (which wraps `invoke("log_message", …)` and imports @tauri-apps/api/core)
// stays app-side. These assert the noop's resolved value + never-throws
// contract, the barrel re-export, plus the purity contract that the module
// neither exports the Tauri factory nor references @tauri-apps/* / invoke /
// log_message (source read off disk, like the updater purity test).

const moduleDir = dirname(fileURLToPath(import.meta.url));
const logSinkSourcePath = resolve(moduleDir, "../log-sink.ts");

const ALL_LEVELS: LogSinkLevel[] = ["info", "warn", "error", "debug"];

describe("createNoopLogSink (AC-003)", () => {
  // TC-003 -> AC-003 - behavior: the noop sink's log() resolves to undefined (void).
  it("should resolve to undefined when log() is called", async () => {
    const sink = createNoopLogSink();

    await expect(sink.log("info", "any message")).resolves.toBeUndefined();
  });

  // TC-003 -> AC-003 - behavior: log() resolves void for every level in the union.
  it("should resolve to undefined for every LogSinkLevel", async () => {
    const sink = createNoopLogSink();

    for (const level of ALL_LEVELS) {
      await expect(sink.log(level, "message")).resolves.toBeUndefined();
    }
  });

  // TC-004 -> AC-003 - side-effect-contract: log() does not throw or reject
  // (best-effort, no native interaction), mirroring the folder-picker noop.
  it("should not throw or reject when log() is called for any level", async () => {
    const sink = createNoopLogSink();

    let rejected = false;
    for (const level of ALL_LEVELS) {
      await sink.log(level, "boom").catch(() => {
        rejected = true;
      });
    }

    expect(rejected).toBe(false);
  });
});

describe("log-sink module purity (AC-002)", () => {
  // TC-002 -> AC-002 - side-effect-contract: the concrete Tauri factory is NOT
  // part of the hoisted module (it stays app-side, like createTauriFolderPicker).
  it("should not export a createTauriLogSink factory", () => {
    expect(
      (logSinkModule as Record<string, unknown>).createTauriLogSink,
    ).toBeUndefined();
  });

  // TC-002 -> AC-002 - behavior: the module source imports no @tauri-apps/*
  // package.
  it("should not import @tauri-apps/* in its source", () => {
    const source = readFileSync(logSinkSourcePath, "utf8");

    expect(source).not.toMatch(/@tauri-apps\//);
  });

  // TC-002 -> AC-002 - behavior: the module source contains no invoke(...) call
  // and never references the log_message command (that binding stays app-side).
  it("should not call invoke or reference log_message in its source", () => {
    const source = readFileSync(logSinkSourcePath, "utf8");

    expect(source).not.toMatch(/\binvoke\s*\(/);
    expect(source).not.toMatch(/log_message/);
  });
});

describe("pureui barrel exports (AC-001)", () => {
  const api = barrel as Record<string, unknown>;

  // TC-001 -> AC-001 - behavior: createNoopLogSink is re-exported from the
  // barrel as a callable factory.
  it("should re-export createNoopLogSink as a function from @/index", () => {
    expect(typeof api.createNoopLogSink).toBe("function");
  });

  // TC-001 -> AC-001 - behavior: the barrel-exported factory builds a working
  // LogSink whose log() honours the void contract (ties the LogSink /
  // LogSinkLevel type re-exports to observable behavior).
  it("should build a working LogSink from the barrel-exported createNoopLogSink", async () => {
    const barrelCreateNoopLogSink = api.createNoopLogSink as () => LogSink;
    const sink = barrelCreateNoopLogSink();
    const level: LogSinkLevel = "warn";

    await expect(sink.log(level, "persist failed")).resolves.toBeUndefined();
  });
});
