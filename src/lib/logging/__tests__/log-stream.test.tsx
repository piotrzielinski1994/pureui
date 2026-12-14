import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  createNoopLogStream,
  createPluginLogStream,
  type LogStream,
  useLogStream,
} from "@/index";

const srcRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return sourceFiles(path);
    }
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const TAURI_IMPORT =
  /(from\s*["']@tauri-apps\/|import\s*\(\s*["']@tauri-apps\/|import\s+["']@tauri-apps\/)/;

function deferredStream() {
  let resolveSubscribe: (unsubscribe: () => void) => void = () => {};
  const subscribe = vi.fn(
    () =>
      new Promise<() => void>((resolve) => {
        resolveSubscribe = resolve;
      }),
  );
  const stream = { subscribe } as unknown as LogStream;
  return {
    stream,
    subscribe,
    resolve: (unsubscribe: () => void) => resolveSubscribe(unsubscribe),
  };
}

async function flush() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe("log stream adapters (F2 AC-010)", () => {
  // behavior: TC-014
  it("should forward plugin records to onLine and resolve the plugin unlisten if subscribed", async () => {
    const unlisten = vi.fn();
    let deliver: (record: { message: string; level: number }) => void =
      () => {};
    const attachLogger = vi.fn(
      async (
        callback: (record: { message: string; level: number }) => void,
      ) => {
        deliver = callback;
        return unlisten;
      },
    );
    const onLine = vi.fn();

    const unsubscribe =
      await createPluginLogStream(attachLogger).subscribe(onLine);
    deliver({ message: "m", level: 4 });

    expect(onLine).toHaveBeenCalledWith("m", 4);
    expect(unsubscribe).toBe(unlisten);
  });

  // behavior: TC-014 (noop)
  it("should resolve a callable unsubscribe and never emit if the stream is the noop", async () => {
    const onLine = vi.fn();

    const unsubscribe = await createNoopLogStream().subscribe(onLine);

    expect(typeof unsubscribe).toBe("function");
    expect(() => unsubscribe()).not.toThrow();
    expect(onLine).not.toHaveBeenCalled();
  });

  // behavior: TC-015
  it("should define the plugin stream in src without importing any @tauri-apps package if the sources are scanned", () => {
    const files = sourceFiles(srcRoot).filter(
      (path) => !path.includes("__tests__"),
    );
    const contents = files.map((path) => readFileSync(path, "utf8"));

    expect(
      contents.some((text) =>
        /export\s+(function|const)\s+createPluginLogStream\b/.test(text),
      ),
    ).toBe(true);
    expect(
      files.filter((_path, index) => TAURI_IMPORT.test(contents[index])),
    ).toEqual([]);
  });
});

