import { beforeEach, describe, expect, it, vi } from "vitest";
import { showUpdateToast } from "@/lib/updater/show-update-toast";
import type { UpdateInfo } from "@/lib/updater/update-controller";
import {
  createHandleUpdateToastSink,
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

describe("createHandleUpdateToastSink", () => {
  function showFake() {
    const handle = { update: vi.fn(), clearAction: vi.fn() };
    const show = vi.fn(
      (
        _message: string,
        _options: {
          persistent: boolean;
          action: { label: string; onClick: () => void };
        },
      ) => handle,
    );
    return { show, handle };
  }

  // side-effect-contract: an available update opens one persistent toast with the version and an "Update now" action.
  it("should show a persistent toast with the version and an Update now action", () => {
    const { show } = showFake();

    showUpdateToast(createHandleUpdateToastSink(show), makeUpdate());

    expect(show).toHaveBeenCalledTimes(1);
    const [message, options] = show.mock.calls[0];
    expect(message).toBe("Update available: 0.2.0");
    expect(options.persistent).toBe(true);
    expect(options.action.label).toBe("Update now");
  });

  // behavior: once download starts the action is cleared and the same handle shows the progress label, then relaunch runs.
  it("should replace the action with the progress label on the same handle and relaunch", async () => {
    const { show, handle } = showFake();
    const relaunch = vi.fn(async () => {});
    const downloadAndInstall = vi.fn(
      async (onProgress: (pct: number) => void) => {
        onProgress(50);
      },
    );
    showUpdateToast(
      createHandleUpdateToastSink(show),
      makeUpdate({ downloadAndInstall, relaunch }),
    );

    show.mock.calls[0][1].action.onClick();
    await flush();

    expect(handle.clearAction).toHaveBeenCalled();
    expect(handle.update).toHaveBeenLastCalledWith("Downloading… 50%");
    expect(relaunch).toHaveBeenCalledTimes(1);
  });

  // behavior: installing and failed are no-ops (no Installing or error toast).
  it("should not show an Installing or error toast if the flow fails", async () => {
    const { show, handle } = showFake();
    const downloadAndInstall = vi.fn(async () => {
      throw new Error("network down");
    });
    showUpdateToast(
      createHandleUpdateToastSink(show),
      makeUpdate({ downloadAndInstall }),
    );

    show.mock.calls[0][1].action.onClick();
    await flush();

    expect(show).toHaveBeenCalledTimes(1);
    expect(handle.update.mock.calls.map(([label]) => label)).toEqual([
      "Downloading… 0%",
    ]);
  });
});
