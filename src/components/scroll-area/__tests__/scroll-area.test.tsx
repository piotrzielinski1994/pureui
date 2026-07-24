import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScrollArea } from "@/components/scroll-area/scroll-area";

// R16 AC-003 / TC-003 + TC-004. Migrated superset of the pq/pr app
// `scroll-area.test.tsx`. Radix only mounts a scrollbar slot once overflow is
// detected, which needs a working ResizeObserver/layout - jsdom has neither, so
// the auto-hide `type="hover"` production default never renders a slot here. We
// force `type="always"` on the render so the slot mounts and we can assert its
// rendered classes; the `type="hover"` + `scrollHideDelay={600}` production
// default itself is asserted from source (the thumb never mounts without a
// measured size, so its class is read from source too - same fallback the app
// test used). We assert observable render output + real source text, never
// implementation internals.

const moduleSource = (): string =>
  readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), "../scroll-area.tsx"),
    "utf8",
  );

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

describe("ScrollArea thin track + hover config (AC-003 / TC-004)", () => {
  // behavior: the mounted scrollbar track is the thin w-1.5, not the old w-2.5/w-2.
  it("should render a thin w-1.5 scrollbar track and not the old w-2.5 or w-2", () => {
    const { container } = renderScrollArea();

    const scrollbar = container.querySelector<HTMLElement>(
      '[data-slot="scroll-area-scrollbar"][data-orientation="vertical"]',
    );
    expect(scrollbar).not.toBeNull();

    const cls = scrollbar?.className ?? "";
    expect(cls).toMatch(/\bw-1\.5\b/);
    expect(cls).not.toMatch(/\bw-2\.5\b/);
    expect(cls).not.toMatch(/\bw-2\b/);
  });

  // behavior: the root data-slot and the viewport data-slot are preserved.
  it("should preserve the scroll-area and scroll-area-viewport data-slots", () => {
    const { container } = renderScrollArea();

    expect(container.querySelector('[data-slot="scroll-area"]')).not.toBeNull();
    expect(
      container.querySelector('[data-slot="scroll-area-viewport"]'),
    ).not.toBeNull();
  });

  // side-effect-contract: the thumb never mounts under jsdom (no measured size),
  // so we assert its bg-foreground/20 class from source - the same legitimate
  // fallback the migrated app test used.
  it("should give the scroll-area-thumb a bg-foreground/20 background in source", () => {
    const source = moduleSource();
    const thumbClass =
      source.match(/scroll-area-thumb"[\s\S]*?className=\{?"([^"]*)"/)?.[1] ??
      "";

    expect(thumbClass).toMatch(/bg-foreground\/20/);
    expect(thumbClass).not.toMatch(/bg-border/);
  });

  // side-effect-contract: the production default wires Radix type="hover" +
  // scrollHideDelay={600} for auto-hide; jsdom can't toggle the runtime fade, so
  // we assert the config is declared in source, not the fade.
  it("should declare type=hover and scrollHideDelay=600 as the production default in source", () => {
    const source = moduleSource();

    expect(source).toMatch(/type=("|')hover\1/);
    expect(source).toMatch(/scrollHideDelay=\{?\s*600\s*\}?/);
  });
});
