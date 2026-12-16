import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import {
  createNoopLogStream,
  createPluginLogStream,
  type LogRecord,
  type LogStream,
  type ReadLogHistory,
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

describe("useLogStream (F2 AC-011)", () => {
  // side-effect-contract: TC-016 - subscribe once per pair, unsubscribe on unmount.
  it("should subscribe once and unsubscribe once on unmount if subscribe resolved first", async () => {
    const fake = deferredStream();
    const unsubscribe = vi.fn();
    const onLine = vi.fn();

    const { rerender, unmount } = renderHook(
      ({ stream }: { stream: LogStream }) => useLogStream(stream, onLine),
      { initialProps: { stream: fake.stream } },
    );
    rerender({ stream: fake.stream });
    fake.resolve(unsubscribe);
    await flush();

    expect(fake.subscribe).toHaveBeenCalledTimes(1);
    expect(unsubscribe).not.toHaveBeenCalled();

    unmount();
    await flush();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  // side-effect-contract: TC-016 - a late subscribe after unmount is torn down at once.
  it("should unsubscribe as soon as subscribe resolves if the component unmounted first", async () => {
    const fake = deferredStream();
    const unsubscribe = vi.fn();

    const { unmount } = renderHook(() => useLogStream(fake.stream, vi.fn()));
    unmount();
    fake.resolve(unsubscribe);
    await flush();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  // behavior: TC-016 - an undefined stream falls back to the noop.
  it("should mount and unmount without throwing if the stream is undefined", async () => {
    expect(() => {
      const { unmount } = renderHook(() => useLogStream(undefined, vi.fn()));
      unmount();
    }).not.toThrow();
    await flush();
  });
});

function fakePlugin() {
  const unlisten = vi.fn();
  let deliver: (record: LogRecord) => void = () => {};
  const attachLogger = vi.fn(async (callback: (record: LogRecord) => void) => {
    deliver = callback;
    return unlisten;
  });
  return {
    attachLogger,
    unlisten,
    emit: (message: string, level = 3) => deliver({ message, level }),
  };
}

function deferredHistory() {
  let resolveRead: (records: LogRecord[]) => void = () => {};
  let rejectRead: (error: unknown) => void = () => {};
  const readHistory = vi.fn(
    () =>
      new Promise<LogRecord[]>((resolve, reject) => {
        resolveRead = resolve;
        rejectRead = reject;
      }),
  );
  return {
    readHistory,
    resolve: (records: LogRecord[]) => resolveRead(records),
    reject: (error: unknown) => rejectRead(error),
  };
}

function rec(message: string, level = 3): LogRecord {
  return { message, level };
}

function delivered(onLine: ReturnType<typeof vi.fn>) {
  return onLine.mock.calls.map(([message, level]) => ({ message, level }));
}

describe("createPluginLogStream with a history reader (F9 AC-006..AC-009)", () => {
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown) => {
    rejections.push(reason);
  };

  afterEach(() => {
    process.off("unhandledRejection", onRejection);
    rejections.length = 0;
  });

  // behavior: TC-006
  it("should deliver the history first, then the held live records without the overlap, then later live records if live records arrive during the read", async () => {
    const plugin = fakePlugin();
    const history = deferredHistory();
    const onLine = vi.fn();

    await createPluginLogStream(
      plugin.attachLogger,
      history.readHistory,
    ).subscribe(onLine);
    plugin.emit("L1");
    plugin.emit("L2");
    await flush();

    expect(onLine).not.toHaveBeenCalled();

    history.resolve([rec("H1"), rec("H2", 5), rec("L1")]);
    await flush();
    plugin.emit("L3");
    await flush();

    expect(delivered(onLine)).toEqual([
      rec("H1"),
      rec("H2", 5),
      rec("L1"),
      rec("L2"),
      rec("L3"),
    ]);
    expect(history.readHistory).toHaveBeenCalledTimes(1);
  });

  // behavior: TC-006
  it("should deliver the history then pass live records straight through if no live record arrived during the read", async () => {
    const plugin = fakePlugin();
    const history = deferredHistory();
    const onLine = vi.fn();

    await createPluginLogStream(
      plugin.attachLogger,
      history.readHistory,
    ).subscribe(onLine);
    history.resolve([rec("H1", 4)]);
    await flush();
    plugin.emit("L1");

    expect(delivered(onLine)).toEqual([rec("H1", 4), rec("L1")]);
  });

  // behavior: TC-006
  it("should deliver both records if a held record has the same text as the last history record but another level", async () => {
    const plugin = fakePlugin();
    const history = deferredHistory();
    const onLine = vi.fn();

    await createPluginLogStream(
      plugin.attachLogger,
      history.readHistory,
    ).subscribe(onLine);
    plugin.emit("A", 3);
    history.resolve([rec("H1"), rec("A", 5)]);
    await flush();

    expect(delivered(onLine)).toEqual([rec("H1"), rec("A", 5), rec("A", 3)]);
  });

  // behavior: TC-007
  it("should drop only the overlapping run if the same text repeats in the history and the held records", async () => {
    const plugin = fakePlugin();
    const history = deferredHistory();
    const onLine = vi.fn();

    await createPluginLogStream(
      plugin.attachLogger,
      history.readHistory,
    ).subscribe(onLine);
    plugin.emit("X");
    plugin.emit("X");
    plugin.emit("X");
    history.resolve([rec("H"), rec("X"), rec("X")]);
    await flush();

    expect(delivered(onLine)).toEqual([rec("H"), rec("X"), rec("X"), rec("X")]);
  });

  // behavior: TC-008
  it("should deliver the held and later live records and let no error escape if the history read rejects", async () => {
    process.on("unhandledRejection", onRejection);
    const plugin = fakePlugin();
    const history = deferredHistory();
    const onLine = vi.fn();

    const unsubscribe = await createPluginLogStream(
      plugin.attachLogger,
      history.readHistory,
    ).subscribe(onLine);
    plugin.emit("L1");
    await flush();

    expect(onLine).not.toHaveBeenCalled();

    history.reject(new Error("log history read failed"));
    await flush();
    plugin.emit("L2");
    await flush();

    expect(history.readHistory).toHaveBeenCalledTimes(1);
    expect(typeof unsubscribe).toBe("function");
    expect(delivered(onLine)).toEqual([rec("L1"), rec("L2")]);
    expect(rejections).toEqual([]);
  });

  // behavior: TC-008 (edge: reader throws synchronously)
  it("should deliver the held and later live records and let no error escape if the history reader throws synchronously", async () => {
    process.on("unhandledRejection", onRejection);
    const plugin = fakePlugin();
    const readHistory = vi.fn<ReadLogHistory>(() => {
      throw new Error("invoke unavailable");
    });
    const onLine = vi.fn();

    const subscribed = createPluginLogStream(
      plugin.attachLogger,
      readHistory,
    ).subscribe(onLine);
    const unsubscribe = await subscribed;
    plugin.emit("L1");
    await flush();
    plugin.emit("L2");
    await flush();

    expect(readHistory).toHaveBeenCalledTimes(1);
    expect(typeof unsubscribe).toBe("function");
    expect(delivered(onLine)).toEqual([rec("L1"), rec("L2")]);
    expect(rejections).toEqual([]);
  });

  // behavior + side-effect-contract: TC-009 (plugin unlisten must run)
  it("should never call onLine again and run the plugin unlisten once if unsubscribed before the history resolves", async () => {
    const plugin = fakePlugin();
    const history = deferredHistory();
    const onLine = vi.fn();

    const unsubscribe = await createPluginLogStream(
      plugin.attachLogger,
      history.readHistory,
    ).subscribe(onLine);
    plugin.emit("held");
    unsubscribe();
    history.resolve([rec("H1")]);
    await flush();
    plugin.emit("late");
    await flush();

    expect(onLine).not.toHaveBeenCalled();
    expect(plugin.unlisten).toHaveBeenCalledTimes(1);
  });

  // behavior: TC-011 (type surface, checked by `npm run typecheck`)
  it("should accept a history reader as the second argument and export LogRecord and ReadLogHistory if imported from the package root", () => {
    expectTypeOf<LogRecord>().toEqualTypeOf<{
      message: string;
      level: number;
    }>();
    expectTypeOf<ReadLogHistory>().toEqualTypeOf<() => Promise<LogRecord[]>>();
    expectTypeOf(createPluginLogStream)
      .parameter(1)
      .toEqualTypeOf<ReadLogHistory | undefined>();
  });
});

describe("createPluginLogStream live copies of history records", () => {
  it("should deliver a history record once if its live copy arrives after the read", async () => {
    const plugin = fakePlugin();
    const history = deferredHistory();
    const onLine = vi.fn();

    await createPluginLogStream(
      plugin.attachLogger,
      history.readHistory,
    ).subscribe(onLine);
    history.resolve([rec("H1"), rec("L1")]);
    await flush();
    plugin.emit("L1");
    plugin.emit("L2");

    expect(delivered(onLine)).toEqual([rec("H1"), rec("L1"), rec("L2")]);
  });

  it("should deliver held records and their later live copies once if the history already holds them", async () => {
    const plugin = fakePlugin();
    const history = deferredHistory();
    const onLine = vi.fn();

    await createPluginLogStream(
      plugin.attachLogger,
      history.readHistory,
    ).subscribe(onLine);
    plugin.emit("L1");
    history.resolve([rec("A"), rec("L1"), rec("L2")]);
    await flush();
    plugin.emit("L2");
    plugin.emit("L3");

    expect(delivered(onLine)).toEqual([
      rec("A"),
      rec("L1"),
      rec("L2"),
      rec("L3"),
    ]);
  });

  it("should deliver a later live record with history text if a new live record came first", async () => {
    const plugin = fakePlugin();
    const history = deferredHistory();
    const onLine = vi.fn();

    await createPluginLogStream(
      plugin.attachLogger,
      history.readHistory,
    ).subscribe(onLine);
    history.resolve([rec("H1")]);
    await flush();
    plugin.emit("L1");
    plugin.emit("H1");

    expect(delivered(onLine)).toEqual([rec("H1"), rec("L1"), rec("H1")]);
  });
});
