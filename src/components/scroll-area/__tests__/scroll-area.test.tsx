import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScrollArea } from "@/components/scroll-area/scroll-area";

// Radix only mounts a scrollbar slot once overflow is detected, which needs a
// working ResizeObserver/layout - jsdom has neither, so the auto-hide
// `type="hover"` production default never renders a slot here. We force
// `type="always"` on the render so the slot mounts.

function renderScrollArea(props?: { horizontal?: boolean }) {
  return render(
    <ScrollArea type="always" className="h-10" {...props}>
      <div style={{ height: "1000px", width: "1000px" }}>tall content</div>
    </ScrollArea>,
  );
}

describe("ScrollArea horizontal opt-in (AC-003 / TC-003)", () => {
  // behavior: with no `horizontal` prop only a vertical scrollbar slot can mount.
  it("should mount only a vertical scrollbar slot when horizontal is not passed", () => {
    const { container } = renderScrollArea();

    expect(
      container.querySelector(
        '[data-slot="scroll-area-scrollbar"][data-orientation="vertical"]',
      ),
    ).not.toBeNull();
    expect(
      container.querySelector(
        '[data-slot="scroll-area-scrollbar"][data-orientation="horizontal"]',
      ),
    ).toBeNull();
  });

  // behavior: passing `horizontal` also mounts a horizontal scrollbar slot.
  it("should also mount a horizontal scrollbar slot when horizontal is true", () => {
    const { container } = renderScrollArea({ horizontal: true });

    expect(
      container.querySelector(
        '[data-slot="scroll-area-scrollbar"][data-orientation="vertical"]',
      ),
    ).not.toBeNull();
    expect(
      container.querySelector(
        '[data-slot="scroll-area-scrollbar"][data-orientation="horizontal"]',
      ),
    ).not.toBeNull();
  });
});
