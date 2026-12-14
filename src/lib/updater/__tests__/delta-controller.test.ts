import { describe, expect, it, vi } from "vitest";
import type { LogSinkLevel } from "@/lib/tauri/log-sink";
import {
  createDeltaUpdateController,
  type DeltaUpdateDeps,
  percentOf,
  type UpdateProgress,
} from "@/lib/updater/delta-controller";

function progressBus() {
  const listeners = new Set<(p: UpdateProgress) => void>();
  return {
    listen: (onProgress: (p: UpdateProgress) => void) => {
      listeners.add(onProgress);
      return Promise.resolve(() => {
        listeners.delete(onProgress);
      });
    },
    emit: (p: UpdateProgress) => {
      for (const listener of listeners) {
        listener(p);
      }
    },
    size: () => listeners.size,
  };
}

function logRecorder() {
  const lines: [LogSinkLevel, string][] = [];
  return {
    log: (level: LogSinkLevel, message: string) => {
      lines.push([level, message]);
    },
    lines,
  };
}

function deps(overrides: Partial<DeltaUpdateDeps> = {}): DeltaUpdateDeps {
  return {
    check: () => Promise.resolve({ version: "0.1.4" }),
    install: () => Promise.resolve(),
    relaunch: () => Promise.resolve(),
    listenProgress: progressBus().listen,
    ...overrides,
  };
}

describe("percentOf", () => {
  // behavior: unknown total keeps the label at 0% instead of NaN.
  it("should report 0 percent if the total is unknown or zero", () => {
    expect(percentOf({ downloaded: 1024, total: null })).toBe(0);
    expect(percentOf({ downloaded: 0, total: 0 })).toBe(0);
  });

  // behavior: the percentage is whole and clamped to 0..100.
  it("should round and clamp the percentage", () => {
    expect(percentOf({ downloaded: 1, total: 3 })).toBe(33);
    expect(percentOf({ downloaded: 300, total: 200 })).toBe(100);
    expect(percentOf({ downloaded: -5, total: 200 })).toBe(0);
  });
});

describe("createDeltaUpdateController check", () => {
  // behavior: no update -> null, so the checker shows no toast.
  it("should return null if there is no update", async () => {
    const controller = createDeltaUpdateController(
      deps({ check: () => Promise.resolve(null) }),
    );

    await expect(controller.check()).resolves.toBeNull();
  });

  // side-effect-contract: the check outcome logs one info line per result.
  it("should log the check outcome as key=value lines without an area prefix", async () => {
    const rec = logRecorder();
    const available = createDeltaUpdateController(deps({ log: rec.log }));
    const none = createDeltaUpdateController(
      deps({ check: () => Promise.resolve(null), log: rec.log }),
    );

    const info = await available.check();
    await none.check();

    expect(info?.version).toBe("0.1.4");
    expect(rec.lines).toEqual([
      ["info", "check available=true version=0.1.4"],
      ["info", "check available=false"],
    ]);
  });

  // behavior + side-effect-contract: a failed check rethrows and logs one error line.
  it("should rethrow and log an error line if the check fails", async () => {
    const rec = logRecorder();
    const controller = createDeltaUpdateController(
      deps({
        check: () => Promise.reject(new Error("offline now")),
        log: rec.log,
      }),
    );

    await expect(controller.check()).rejects.toThrow("offline now");
    expect(rec.lines).toEqual([["error", 'check failed error="offline now"']]);
  });
});

describe("createDeltaUpdateController install", () => {
  // behavior: percent is whole, clamped, 0 while the total is unknown.
  it("should report 25, 100 and 0 percent if progress is 50 of 200, 250 of 200 and 10 of unknown", async () => {
    const bus = progressBus();
    const controller = createDeltaUpdateController(
      deps({
        listenProgress: bus.listen,
        install: async () => {
          bus.emit({ downloaded: 50, total: 200 });
          bus.emit({ downloaded: 250, total: 200 });
          bus.emit({ downloaded: 10, total: null });
        },
      }),
    );

    const update = await controller.check();
    const seen: number[] = [];
    await update?.downloadAndInstall((pct) => seen.push(pct));

    expect(seen).toEqual([25, 100, 0]);
  });

  // side-effect-contract: listen before install, unsubscribe after it settles, on success and failure.
  it("should listen, install, then unsubscribe whether install resolves or rejects", async () => {
    const order: string[] = [];
    let fail = false;
    const controller = createDeltaUpdateController(
      deps({
        listenProgress: () => {
          order.push("listen");
          return Promise.resolve(() => {
            order.push("unlisten");
          });
        },
        install: async () => {
          order.push("install");
          if (fail) {
            throw new Error("installer failed");
          }
        },
      }),
    );

    const update = await controller.check();
    await update?.downloadAndInstall(() => {});
    fail = true;
    await expect(update?.downloadAndInstall(() => {})).rejects.toThrow(
      "installer failed",
    );

    expect(order).toEqual([
      "listen",
      "install",
      "unlisten",
      "listen",
      "install",
      "unlisten",
    ]);
  });

  // side-effect-contract: install start, done and failure each log one line.
  it("should log install start and done, or start and failed with the error", async () => {
    const rec = logRecorder();
    let fail = false;
    const controller = createDeltaUpdateController(
      deps({
        log: rec.log,
        install: async () => {
          if (fail) {
            throw new Error("disk full");
          }
        },
      }),
    );
    const update = await controller.check();
    rec.lines.length = 0;

    await update?.downloadAndInstall(() => {});
    fail = true;
    await expect(update?.downloadAndInstall(() => {})).rejects.toThrow(
      "disk full",
    );

    expect(rec.lines).toEqual([
      ["info", "install start version=0.1.4"],
      ["info", "install done version=0.1.4"],
      ["info", "install start version=0.1.4"],
      ["error", 'install failed version=0.1.4 error="disk full"'],
    ]);
  });

  // behavior + side-effect-contract: a second install while one runs is rejected with one warn line and starts no second download.
  it("should reject the second install with update already in progress if one is still running", async () => {
    const rec = logRecorder();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const install = vi.fn(() => gate);
    const controller = createDeltaUpdateController(
      deps({ install, log: rec.log }),
    );
    const fromToast = await controller.check();
    const fromSettings = await controller.check();

    const first = fromToast?.downloadAndInstall(() => {});
    const second = fromSettings?.downloadAndInstall(() => {});

    await expect(second).rejects.toThrow("update already in progress");
    release();
    await first;
    const third = fromSettings?.downloadAndInstall(() => {});
    await third;
    expect(install).toHaveBeenCalledTimes(2);
    expect(rec.lines.filter(([level]) => level === "warn")).toEqual([
      ["warn", "install rejected reason=in_progress version=0.1.4"],
    ]);
  });

  // behavior: a failing progress subscription frees the guard so a retry can run.
  it("should allow a retry if the progress subscription fails", async () => {
    let attempts = 0;
    const install = vi.fn(() => Promise.resolve());
    const controller = createDeltaUpdateController(
      deps({
        install,
        listenProgress: () => {
          attempts += 1;
          return attempts === 1
            ? Promise.reject(new Error("no event bus"))
            : Promise.resolve(() => {});
        },
      }),
    );
    const update = await controller.check();

    await expect(update?.downloadAndInstall(() => {})).rejects.toThrow(
      "no event bus",
    );
    await update?.downloadAndInstall(() => {});

    expect(install).toHaveBeenCalledTimes(1);
  });
});

describe("createDeltaUpdateController relaunch", () => {
  // side-effect-contract: relaunch goes through the injected dependency and logs one line.
  it("should relaunch through the injected dependency and log it", async () => {
    const rec = logRecorder();
    const relaunch = vi.fn(() => Promise.resolve());
    const controller = createDeltaUpdateController(
      deps({ relaunch, log: rec.log }),
    );
    const update = await controller.check();
    rec.lines.length = 0;

    await update?.relaunch();

    expect(relaunch).toHaveBeenCalledTimes(1);
    expect(rec.lines).toEqual([["info", "relaunch version=0.1.4"]]);
  });
});
