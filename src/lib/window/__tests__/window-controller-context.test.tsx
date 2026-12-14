import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import * as pureui from "@/index";
import {
  useWindowController,
  type WindowController,
  WindowControllerProvider,
  WindowFullscreenSync,
} from "@/index";

const windowDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function createFakeController(fullscreen = false) {
  const unsubscribe = vi.fn();
  let listener: ((value: boolean) => void) | undefined;
  const controller = {
    isFullscreen: vi.fn(async () => fullscreen),
    setFullscreen: vi.fn(async (_value: boolean) => {}),
    onFullscreenChange: vi.fn(async (next: (value: boolean) => void) => {
      listener = next;
      return unsubscribe;
    }),
  } satisfies WindowController;
  return {
    controller,
    unsubscribe,
    emit(value: boolean) {
      if (!listener) {
        throw new Error("emit called before WindowFullscreenSync subscribed");
      }
      listener(value);
    },
  };
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("WindowControllerProvider (R4 AC-001)", () => {
  // behavior: TC-001
  it("should hand the provided controller to useWindowController if rendered inside the provider", async () => {
    const fake = createFakeController(true);
    let seen: WindowController | undefined;

    function Probe() {
      const controller = useWindowController();
      const [value, setValue] = useState("pending");
      seen = controller;
      useEffect(() => {
        controller.isFullscreen().then((result) => setValue(String(result)));
      }, [controller]);
      return <span data-testid="fullscreen">{value}</span>;
    }

    render(
      <WindowControllerProvider controller={fake.controller}>
        <Probe />
      </WindowControllerProvider>,
    );

    expect(await screen.findByText("true")).toBeInTheDocument();
    expect(seen).toBe(fake.controller);
    expect(fake.controller.isFullscreen).toHaveBeenCalledTimes(1);
  });
});

describe("useWindowController outside a provider (R4 AC-002)", () => {
  // behavior: TC-002
  it("should return a noop controller if no provider is mounted", async () => {
    let seen: WindowController | undefined;

    function Probe() {
      seen = useWindowController();
      return null;
    }

    render(<Probe />);
    if (!seen) {
      throw new Error("probe did not render");
    }

    await expect(seen.isFullscreen()).resolves.toBe(false);
    await expect(seen.setFullscreen(true)).resolves.toBeUndefined();
    const unsubscribe = await seen.onFullscreenChange(() => {});
    expect(unsubscribe()).toBeUndefined();
  });
});

describe("WindowFullscreenSync (R4 AC-003)", () => {
  // side-effect-contract: TC-003 - restore once, render nothing, no save for an equal change.
  it("should restore fullscreen once and render nothing if saved is true", async () => {
    const fake = createFakeController();
    const onSave = vi.fn();

    const { container } = render(
      <WindowFullscreenSync
        controller={fake.controller}
        saved={true}
        onSave={onSave}
      />,
    );

    await waitFor(() =>
      expect(fake.controller.onFullscreenChange).toHaveBeenCalledTimes(1),
    );
    expect(fake.controller.setFullscreen).toHaveBeenCalledTimes(1);
    expect(fake.controller.setFullscreen).toHaveBeenCalledWith(true);
    expect(container).toBeEmptyDOMElement();

    act(() => {
      fake.emit(true);
    });

    expect(onSave).not.toHaveBeenCalled();
  });

  // side-effect-contract: TC-004 - no forced windowed mode, a differing change is saved.
  it("should not force fullscreen and should save a differing change if saved is false", async () => {
    const fake = createFakeController();
    const onSave = vi.fn();

    render(
      <WindowFullscreenSync
        controller={fake.controller}
        saved={false}
        onSave={onSave}
      />,
    );

    await waitFor(() =>
      expect(fake.controller.onFullscreenChange).toHaveBeenCalledTimes(1),
    );
    expect(fake.controller.setFullscreen).not.toHaveBeenCalled();

    act(() => {
      fake.emit(true);
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(true);
  });

  // side-effect-contract: TC-005 - prop churn neither resubscribes nor restores; the latest onSave wins.
  it("should keep one subscription and route the next change to the latest onSave if props change", async () => {
    const fake = createFakeController();
    const firstOnSave = vi.fn();
    const latestOnSave = vi.fn();

    const { rerender } = render(
      <WindowFullscreenSync
        controller={fake.controller}
        saved={false}
        onSave={firstOnSave}
      />,
    );
    await waitFor(() =>
      expect(fake.controller.onFullscreenChange).toHaveBeenCalledTimes(1),
    );

    rerender(
      <WindowFullscreenSync
        controller={fake.controller}
        saved={true}
        onSave={latestOnSave}
      />,
    );
    await flushMicrotasks();

    expect(fake.controller.onFullscreenChange).toHaveBeenCalledTimes(1);
    expect(fake.controller.setFullscreen).not.toHaveBeenCalled();

    act(() => {
      fake.emit(false);
    });

    expect(firstOnSave).not.toHaveBeenCalled();
    expect(latestOnSave).toHaveBeenCalledTimes(1);
    expect(latestOnSave).toHaveBeenCalledWith(false);
  });

  // side-effect-contract: TC-006 - unmount runs the unsubscribe once.
  it("should run the fullscreen unsubscribe once if unmounted", async () => {
    const fake = createFakeController();

    const { unmount } = render(
      <WindowFullscreenSync
        controller={fake.controller}
        saved={false}
        onSave={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(fake.controller.onFullscreenChange).toHaveBeenCalledTimes(1),
    );
    await flushMicrotasks();

    unmount();

    await waitFor(() => expect(fake.unsubscribe).toHaveBeenCalledTimes(1));
  });
});

describe("window exports (R4 AC-001, AC-003, AC-004)", () => {
  // behavior: TC-007
  it("should export the provider, the hook and WindowFullscreenSync as functions if the index is imported", () => {
    expect(typeof pureui.WindowControllerProvider).toBe("function");
    expect(typeof pureui.useWindowController).toBe("function");
    expect(typeof pureui.WindowFullscreenSync).toBe("function");
  });

  // behavior: TC-008
  it("should define the window modules without any @tauri-apps import if src/lib/window is scanned", () => {
    const files = readdirSync(windowDir)
      .filter((name) => /\.(ts|tsx)$/.test(name))
      .map((name) => readFileSync(join(windowDir, name), "utf8"));

    expect(
      files.some((text) =>
        /export\s+function\s+WindowFullscreenSync\b/.test(text),
      ),
    ).toBe(true);
    expect(files.some((text) => text.includes("@tauri-apps"))).toBe(false);
  });
});
