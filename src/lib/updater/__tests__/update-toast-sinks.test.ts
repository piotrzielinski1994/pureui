import { beforeEach, describe, expect, it, vi } from "vitest";
import * as pureui from "@/index";
import { showUpdateToast } from "@/lib/updater/show-update-toast";
import type { UpdateInfo } from "@/lib/updater/update-controller";
import {
  createSonnerUpdateToastSink,
  type SonnerToastOptions,
  UPDATE_TOAST_ID,
} from "@/lib/updater/update-toast-sinks";

function makeUpdate(overrides: Partial<UpdateInfo> = {}): UpdateInfo {
  return {
    version: "0.2.0",
    downloadAndInstall: vi.fn(async () => {}),
    relaunch: vi.fn(async () => {}),
    ...overrides,
  };
}

function flush() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

function sonnerFake() {
  return Object.assign(
    vi.fn((_message: string, _options: SonnerToastOptions) => "id"),
    { error: vi.fn((_message: string, _options: SonnerToastOptions) => "id") },
  );
}

describe("createSonnerUpdateToastSink", () => {
  let toast: ReturnType<typeof sonnerFake>;

  beforeEach(() => {
    toast = sonnerFake();
  });

  // side-effect-contract: the presented toast carries the version, a stable id, duration Infinity, a closeButton and an "Update now" action.
  it("should present a persistent closeButton toast with a stable id and the version", () => {
    showUpdateToast(createSonnerUpdateToastSink(toast), makeUpdate());

    expect(toast).toHaveBeenCalledTimes(1);
    const [message, options] = toast.mock.calls[0];
    expect(message).toBe("Update available: 0.2.0");
    expect(options).toMatchObject({
      id: UPDATE_TOAST_ID,
      duration: Infinity,
      closeButton: true,
      action: { label: "Update now" },
    });
  });

  // side-effect-contract: every step reuses the same id (updates in place): progress, then Installing.
  it("should keep progress and Installing on one stable id", async () => {
    const downloadAndInstall = vi.fn(
      async (onProgress: (pct: number) => void) => {
        onProgress(42);
      },
    );
    showUpdateToast(
      createSonnerUpdateToastSink(toast),
      makeUpdate({ downloadAndInstall }),
    );

    toast.mock.calls[0][1].action?.onClick();
    await flush();

    const ids = toast.mock.calls.map(([, options]) => options.id);
    expect(ids.every((id) => id === UPDATE_TOAST_ID)).toBe(true);
    const messages = toast.mock.calls.map(([message]) => message);
    expect(messages).toContain("Downloading… 42%");
    expect(messages.at(-1)).toBe("Installing…");
  });

  // side-effect-contract: a thrown download surfaces an error toast on the same id.
  it("should show an error toast if the update flow throws", async () => {
    const downloadAndInstall = vi.fn(async () => {
      throw new Error("network down");
    });
    showUpdateToast(
      createSonnerUpdateToastSink(toast),
      makeUpdate({ downloadAndInstall }),
    );

    toast.mock.calls[0][1].action?.onClick();
    await flush();

    expect(toast.error).toHaveBeenCalledWith("Update failed", {
      id: UPDATE_TOAST_ID,
      duration: Infinity,
    });
  });
});

describe("update toast sink (F1 AC-006, AC-007)", () => {
  // behavior: TC-008
  it("should export only the sonner update toast sink if the package index is imported", () => {
    expect(typeof pureui.createSonnerUpdateToastSink).toBe("function");
    expect(pureui).not.toHaveProperty("createHandleUpdateToastSink");
  });

  // side-effect-contract: TC-009 - every step after Update now updates the one persistent toast and drops the action.
  it("should drop the Update now action and keep one persistent toast id if the download reports progress", async () => {
    const toast = sonnerFake();
    const downloadAndInstall = vi.fn(
      async (onProgress: (pct: number) => void) => {
        onProgress(0);
        onProgress(42);
      },
    );
    showUpdateToast(
      createSonnerUpdateToastSink(toast),
      makeUpdate({ version: "0.3.0", downloadAndInstall }),
    );

    const [message, options] = toast.mock.calls[0];
    expect(message).toBe("Update available: 0.3.0");
    expect(options).toMatchObject({
      id: UPDATE_TOAST_ID,
      duration: Infinity,
      closeButton: true,
      action: { label: "Update now" },
    });
    const click = options.action?.onClick as unknown as (event: {
      preventDefault: () => void;
    }) => void;
    click({ preventDefault: () => {} });
    await flush();

    const steps = toast.mock.calls.slice(1);
    const progress = steps.filter(([label]) =>
      label.startsWith("Downloading…"),
    );
    expect(progress.map(([label]) => label)).toEqual(
      expect.arrayContaining(["Downloading… 0%", "Downloading… 42%"]),
    );
    for (const [, stepOptions] of progress) {
      expect(stepOptions.id).toBe(UPDATE_TOAST_ID);
      expect(stepOptions.duration).toBe(Infinity);
      expect("action" in stepOptions).toBe(true);
      expect(stepOptions.action).toBeUndefined();
    }
    const [lastLabel, lastOptions] = steps[steps.length - 1];
    expect(lastLabel).toBe("Installing…");
    expect(lastOptions.id).toBe(UPDATE_TOAST_ID);
    expect(lastOptions.action).toBeUndefined();
  });
});
