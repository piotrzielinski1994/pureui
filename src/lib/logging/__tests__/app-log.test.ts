import { afterEach, describe, expect, it, vi } from "vitest";

import { createAppLog } from "@/lib/logging/app-log";
import type { LogSink } from "@/lib/tauri/log-sink";

type TauriWindow = Window & { __TAURI_INTERNALS__?: unknown };

function setHost(present: boolean) {
  const target = window as TauriWindow;
  if (present) {
    target.__TAURI_INTERNALS__ = {};
    return;
  }
  delete target.__TAURI_INTERNALS__;
}

function fakeSink() {
  const log = vi.fn<LogSink["log"]>().mockResolvedValue(undefined);
  return { log };
}

function spyConsole() {
  return {
    trace: vi.spyOn(console, "trace").mockImplementation(() => {}),
    debug: vi.spyOn(console, "debug").mockImplementation(() => {}),
    info: vi.spyOn(console, "info").mockImplementation(() => {}),
    warn: vi.spyOn(console, "warn").mockImplementation(() => {}),
    error: vi.spyOn(console, "error").mockImplementation(() => {}),
    log: vi.spyOn(console, "log").mockImplementation(() => {}),
  };
}

afterEach(() => {
  setHost(false);
  vi.restoreAllMocks();
});

describe("createAppLog with a Tauri host (R12 AC-001)", () => {
  // TC-001 - side-effect-contract: every level reaches the sink port unmapped, never the console.
  it("should send each of the 5 levels to the sink once and write nothing to the console if a Tauri host is present", () => {
    setHost(true);
    const sink = fakeSink();
    const consoleSpies = spyConsole();
    const { log } = createAppLog(sink);

    log.trace("t");
    log.debug("d");
    log.info("i");
    log.warn("w");
    log.error("e");

    expect(sink.log.mock.calls).toEqual([
      ["trace", "t"],
      ["debug", "d"],
      ["info", "i"],
      ["warn", "w"],
      ["error", "e"],
    ]);
    for (const spy of Object.values(consoleSpies)) {
      expect(spy).not.toHaveBeenCalled();
    }
  });

  // TC-002 - side-effect-contract: the host is read at write time, not at creation.
  it("should send the line to the sink if the Tauri host appears after the facade was created", () => {
    setHost(false);
    const sink = fakeSink();
    spyConsole();
    const { log } = createAppLog(sink);
    setHost(true);

    log.info("x");

    expect(sink.log.mock.calls).toEqual([["info", "x"]]);
  });
});

describe("createAppLog without a Tauri host (R12 AC-002)", () => {
  // TC-003 - side-effect-contract: console fallback, trace as console.debug.
  it("should write to the console method of the same level, trace as console.debug, and never to the sink if no Tauri host is present", () => {
    setHost(false);
    const sink = fakeSink();
    const consoleSpies = spyConsole();
    const { log } = createAppLog(sink);

    log.warn("x");
    log.trace("y");

    expect(consoleSpies.warn).toHaveBeenCalledTimes(1);
    expect(consoleSpies.warn).toHaveBeenCalledWith("x");
    expect(consoleSpies.debug).toHaveBeenCalledTimes(1);
    expect(consoleSpies.debug).toHaveBeenCalledWith("y");
    expect(consoleSpies.trace).not.toHaveBeenCalled();
    expect(sink.log).not.toHaveBeenCalled();
  });
});

describe("createAppLog sink failures (R12 AC-003)", () => {
  // TC-004 - behavior: a write returns undefined, never throws, leaves no unhandled rejection.
  it.each([
    ["rejects", () => Promise.reject(new Error("plugin down"))],
    [
      "throws synchronously",
      () => {
        throw new Error("plugin exploded");
      },
    ],
  ])(
    "should return undefined without throwing or an unhandled rejection if the sink %s",
    async (_case, impl) => {
      setHost(true);
      const sink: LogSink = { log: vi.fn(impl) };
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => {
        unhandled.push(reason);
      };
      process.on("unhandledRejection", onUnhandled);
      try {
        const { log } = createAppLog(sink);

        let result: unknown = "not called";
        expect(() => {
          result = log.error("x");
        }).not.toThrow();
        expect(result).toBeUndefined();
        await new Promise((resolve) => setTimeout(resolve, 20));

        expect(unhandled).toEqual([]);
      } finally {
        process.off("unhandledRejection", onUnhandled);
      }
    },
  );
});

describe("createAppLog logError (R12 AC-004)", () => {
  // TC-005 - side-effect-contract: one error line "<message>: <String(error)>".
  it("should write one error line joining the message and the stringified error if logError is called", () => {
    setHost(true);
    const sink = fakeSink();
    const { logError } = createAppLog(sink);

    logError("deck: save failed deck=d1", new Error("EACCES"));

    expect(sink.log.mock.calls).toEqual([
      ["error", "deck: save failed deck=d1: Error: EACCES"],
    ]);
  });
});

describe("createAppLog logOutcome (R12 AC-005)", () => {
  // TC-006 - behavior: never rejects; one info line on success, one error line on failure.
  it.each([
    {
      outcome: "fulfilled",
      work: () => Promise.resolve("done"),
      expected: [["info", "deck: saved deck=d1"]],
    },
    {
      outcome: "rejected",
      work: () => Promise.reject(new Error("x")),
      expected: [["error", "deck: save failed deck=d1: Error: x"]],
    },
  ])(
    "should resolve and write only the matching line if the work is $outcome",
    async ({ work, expected }) => {
      setHost(true);
      const sink = fakeSink();
      const { logOutcome } = createAppLog(sink);

      await expect(
        logOutcome(work(), "deck: saved deck=d1", "deck: save failed deck=d1"),
      ).resolves.toBeUndefined();

      expect(sink.log.mock.calls).toEqual(expected);
    },
  );
});

describe("createAppLog redact option (R12 AC-006)", () => {
  // TC-007 - behavior: every line is masked once, on the sink and the console path.
  it("should write the redacted text once per line on both the sink and the console path if redact is given", () => {
    const redact = vi.fn((text: string) => text.replaceAll("s3cr3t", "***"));
    const sink = fakeSink();
    const consoleSpies = spyConsole();
    const { log, logError } = createAppLog(sink, { redact });

    setHost(true);
    log.info("a s3cr3t");
    setHost(false);
    logError("f", new Error("s3cr3t"));

    expect(sink.log.mock.calls).toEqual([["info", "a ***"]]);
    expect(consoleSpies.error).toHaveBeenCalledWith("f: Error: ***");
    expect(redact).toHaveBeenCalledTimes(2);
  });

  // TC-007 - behavior: no redact option leaves the text as written.
  it("should write the text unchanged if no redact option is given", () => {
    setHost(true);
    const sink = fakeSink();
    const { log } = createAppLog(sink);

    log.info("a s3cr3t");

    expect(sink.log.mock.calls).toEqual([["info", "a s3cr3t"]]);
  });
});

describe("pureui public exports (R12 AC-011)", () => {
  // TC-011 - behavior: the package entry exposes the facade and both sink factories.
  it("should export createAppLog, createInvokeLogSink and createPluginLogSink as functions from the package entry", async () => {
    const pureui = await import("@/index");
    const exported = pureui as Record<string, unknown>;

    expect(typeof exported.createAppLog).toBe("function");
    expect(typeof exported.createInvokeLogSink).toBe("function");
    expect(typeof exported.createPluginLogSink).toBe("function");
  });
});
