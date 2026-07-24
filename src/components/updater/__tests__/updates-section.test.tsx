import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { UpdatesSection } from "@/components/updater/updates-section";
import type {
  UpdateToastHandle,
  UpdateToastSink,
} from "@/lib/updater/show-update-toast";
import type {
  UpdateController,
  UpdateInfo,
} from "@/lib/updater/update-controller";

// R18 - UpdatesSection superset behavior (TC-003..TC-008). The section is the
// SUT; only the injected controller / sink / notify are synthetic in-memory
// fakes. NO app module and NO toast library is imported: the update-lifecycle
// sink and the two one-shot notifications enter as props, exactly as each app
// wires them at its render site. We assert observable output (rendered text,
// button state) and the injected side-effect contracts (which port was driven),
// never how the component is implemented.

function makeUpdate(version = "v0.2.0"): UpdateInfo {
  return {
    version,
    downloadAndInstall: vi.fn(async () => {}),
    relaunch: vi.fn(async () => {}),
  };
}

function makeSink() {
  const handle: UpdateToastHandle = {
    progress: vi.fn(),
    installing: vi.fn(),
    failed: vi.fn(),
  };
  const present = vi.fn<
    (args: { message: string; onUpdateNow: () => void }) => UpdateToastHandle
  >(() => handle);
  const sink: UpdateToastSink = { present };
  return { sink, present, handle };
}

function makeNotify() {
  return {
    info: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string) => void>(),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderSection(opts: {
  check: () => Promise<UpdateInfo | null>;
  getVersion?: () => Promise<string>;
}) {
  const controller: UpdateController & { check: ReturnType<typeof vi.fn> } = {
    check: vi.fn(opts.check),
  };
  const { sink, present, handle } = makeSink();
  const notify = makeNotify();
  const utils = render(
    <UpdatesSection
      controller={controller}
      getVersion={opts.getVersion ?? (async () => "1.2.3")}
      sink={sink}
      notify={notify}
    />,
  );
  return { controller, sink, present, handle, notify, ...utils };
}

describe("UpdatesSection", () => {
  // TC-003 - behavior: the injected version renders, with a "…" fallback shown
  // until getVersion resolves.
  it("should render the injected app version and show … until getVersion resolves", async () => {
    const version = deferred<string>();
    renderSection({
      check: async () => null,
      getVersion: () => version.promise,
    });

    expect(screen.getByText("Current version: …")).toBeInTheDocument();

    version.resolve("1.4.2");

    expect(
      await screen.findByText("Current version: 1.4.2"),
    ).toBeInTheDocument();
  });

  // TC-003 - behavior: the section renders the "Updates" heading.
  it("should render the Updates heading", async () => {
    renderSection({ check: async () => null });

    expect(
      await screen.findByRole("heading", { name: "Updates" }),
    ).toBeInTheDocument();
  });

  // TC-004 - side-effect-contract: a check finding no update fires the injected
  // latest-version notification (not the sink, not the error notify) and the
  // button returns to enabled.
  it("should fire the injected latest-version notification and re-enable the button if the check finds no update", async () => {
    const user = userEvent.setup();
    const { controller, notify, present } = renderSection({
      check: async () => null,
    });

    const button = await screen.findByRole("button", {
      name: /check for updates/i,
    });
    await user.click(button);

    await waitFor(() => expect(controller.check).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(notify.info).toHaveBeenCalledWith("You're on the latest version"),
    );
    expect(notify.error).not.toHaveBeenCalled();
    expect(present).not.toHaveBeenCalled();
    await waitFor(() => expect(button).toBeEnabled());
  });

  // TC-005 - side-effect-contract: a check finding an update drives
  // showUpdateToast against the injected sink (present called with a message
  // carrying the version + an onUpdateNow action), and neither notification fires.
  it("should drive showUpdateToast against the injected sink if the check finds an update", async () => {
    const user = userEvent.setup();
    const { present, notify } = renderSection({
      check: async () => makeUpdate("v0.2.0"),
    });

    await user.click(
      await screen.findByRole("button", { name: /check for updates/i }),
    );

    await waitFor(() => expect(present).toHaveBeenCalledTimes(1));
    const args = present.mock.calls[0][0];
    expect(args.message).toContain("v0.2.0");
    expect(typeof args.onUpdateNow).toBe("function");
    expect(notify.info).not.toHaveBeenCalled();
    expect(notify.error).not.toHaveBeenCalled();
  });

  // TC-006 - side-effect-contract: a rejected check fires the injected
  // check-failed notification (error seam, not info) and the button returns to
  // enabled (not stuck disabled).
  it("should fire the injected check-failed notification and re-enable the button if the check rejects", async () => {
    const user = userEvent.setup();
    const { notify } = renderSection({
      check: async () => {
        throw new Error("offline");
      },
    });

    const button = await screen.findByRole("button", {
      name: /check for updates/i,
    });
    await user.click(button);

    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith("Update check failed"),
    );
    expect(notify.info).not.toHaveBeenCalled();
    await waitFor(() => expect(button).toBeEnabled());
  });

  // TC-007 - behavior + side-effect-contract: while a check is pending the button
  // is disabled with a "Checking…" label, a second click starts no second check
  // (check called exactly once), and resolving the pending check re-enables it.
  it("should disable the button with a Checking… label in flight and ignore a second click", async () => {
    const user = userEvent.setup();
    const pending = deferred<UpdateInfo | null>();
    const { controller } = renderSection({ check: () => pending.promise });

    const button = await screen.findByRole("button", {
      name: /check for updates/i,
    });
    await user.click(button);

    await waitFor(() => expect(button).toBeDisabled());
    expect(
      screen.getByRole("button", { name: /checking…/i }),
    ).toBeInTheDocument();

    await user.click(button).catch(() => {});
    expect(controller.check).toHaveBeenCalledTimes(1);

    pending.resolve(null);

    await waitFor(() => expect(button).toBeEnabled());
    expect(
      screen.getByRole("button", { name: /check for updates/i }),
    ).toBeInTheDocument();
  });

  // TC-008 - behavior: the control is the pureui outline Button (carries the
  // outline variant classes + the pureui data-slot), NOT purequery's raw
  // <button> with hand-rolled border-border/bg-transparent classes.
  it("should render the control as the pureui outline Button, not a raw hand-rolled button", async () => {
    renderSection({ check: async () => null });

    const button = await screen.findByRole("button", {
      name: /check for updates/i,
    });

    expect(button).toHaveAttribute("data-slot", "button");
    expect(button.className).toContain("bg-background");
    expect(button.className).toContain("border");
    expect(button.className).not.toContain("border-border");
    expect(button.className).not.toContain("bg-transparent");
  });
});
