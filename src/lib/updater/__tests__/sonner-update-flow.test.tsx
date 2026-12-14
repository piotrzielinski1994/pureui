import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createSonnerUpdateToastSink,
  showUpdateToast,
  Toaster,
  type UpdateInfo,
} from "@/index";

afterEach(() => {
  act(() => {
    toast.dismiss();
  });
});

describe("update flow in the shared Toaster (F1 AC-007)", () => {
  // behavior: TC-010
  it("should turn the one update toast into a Downloading toast without the Update now action if Update now is clicked", async () => {
    const user = userEvent.setup();
    const update: UpdateInfo = {
      version: "0.3.0",
      downloadAndInstall: vi.fn(() => new Promise<void>(() => {})),
      relaunch: vi.fn(async () => {}),
    };
    render(<Toaster />);
    act(() => {
      showUpdateToast(createSonnerUpdateToastSink(toast), update);
    });

    await user.click(await screen.findByRole("button", { name: "Update now" }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });

    expect(screen.getByText("Downloading… 0%")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Update now" }),
    ).not.toBeInTheDocument();
    expect(document.querySelectorAll("[data-sonner-toast]")).toHaveLength(1);
    expect(screen.getByRole("button", { name: /close/i })).toBeInTheDocument();
  });
});
