import { describe, expect, it, vi } from "vitest";

import {
  createInvokeLogSink,
  createNoopLogSink,
  createPluginLogSink,
} from "@/lib/tauri/log-sink";

describe("createNoopLogSink (AC-003)", () => {
  it("should resolve to undefined when log() is called", async () => {
    const sink = createNoopLogSink();

    await expect(sink.log("info", "any message")).resolves.toBeUndefined();
  });

  // TC-010 -> AC-009 - behavior: trace is a sink level, the noop still resolves.
  it("should resolve to undefined if log() is called at trace level", async () => {
    const sink = createNoopLogSink();

    await expect(sink.log("trace", "x")).resolves.toBeUndefined();
  });
});

describe("createInvokeLogSink (R12 AC-007)", () => {
  // TC-008 - side-effect-contract: one log_message command per line.
  it("should send one log_message command with the level and message and resolve undefined if invoke resolves", async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);

    await expect(
      createInvokeLogSink(invoke).log("trace", "x"),
    ).resolves.toBeUndefined();
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("log_message", {
      level: "trace",
      message: "x",
    });
  });

  // TC-008 - behavior: a failing transport never surfaces.
  it.each([
    ["rejects", () => Promise.reject(new Error("no host"))],
    [
      "throws synchronously",
      () => {
        throw new Error("no host");
      },
    ],
  ])("should resolve undefined if invoke %s", async (_case, impl) => {
    const invoke = vi.fn(impl);

    await expect(
      createInvokeLogSink(invoke).log("error", "x"),
    ).resolves.toBeUndefined();
  });
});

describe("createPluginLogSink (R12 AC-008)", () => {
  function writers() {
    return {
      trace: vi.fn().mockResolvedValue(undefined),
      debug: vi.fn().mockResolvedValue(undefined),
      info: vi.fn().mockResolvedValue(undefined),
      warn: vi.fn().mockResolvedValue(undefined),
      error: vi.fn().mockResolvedValue(undefined),
    };
  }

  // TC-009 - side-effect-contract: the line goes to the writer of its level only.
  it("should call only the writer of the same level with the message if log() is called", async () => {
    const w = writers();

    await expect(
      createPluginLogSink(w).log("warn", "x"),
    ).resolves.toBeUndefined();
    expect(w.warn).toHaveBeenCalledTimes(1);
    expect(w.warn).toHaveBeenCalledWith("x");
    expect(w.trace).not.toHaveBeenCalled();
    expect(w.debug).not.toHaveBeenCalled();
    expect(w.info).not.toHaveBeenCalled();
    expect(w.error).not.toHaveBeenCalled();
  });

  // TC-009 - behavior: a failing writer never surfaces.
  it.each([
    ["rejects", () => Promise.reject(new Error("plugin down"))],
    [
      "throws synchronously",
      () => {
        throw new Error("plugin down");
      },
    ],
  ])("should resolve undefined if the writer %s", async (_case, impl) => {
    const w = { ...writers(), info: vi.fn(impl) };

    await expect(
      createPluginLogSink(w).log("info", "x"),
    ).resolves.toBeUndefined();
  });
});
