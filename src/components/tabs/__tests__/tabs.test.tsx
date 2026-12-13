import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/tabs/tabs";

// R16 AC-004 / TC-005 + TC-006. Renders the hoisted Tabs set under jsdom and
// asserts observable output: the active content shown, the data-slot/
// data-variant/data-orientation attributes, and the tabsListVariants cva output.

describe("Tabs render + line variant (AC-004 / TC-005)", () => {
  // behavior: only the active tab's content is shown.
  it("should show the active tab's content when rendered with a defaultValue", () => {
    const { container } = render(
      <Tabs defaultValue="a">
        <TabsList variant="line">
          <TabsTrigger value="a">Tab A</TabsTrigger>
          <TabsTrigger value="b">Tab B</TabsTrigger>
        </TabsList>
        <TabsContent value="a">Alpha content</TabsContent>
        <TabsContent value="b">Beta content</TabsContent>
      </Tabs>,
    );

    expect(screen.getByText("Alpha content")).toBeInTheDocument();
    expect(screen.queryByText("Beta content")).not.toBeInTheDocument();
    expect(
      container
        .querySelector('[data-slot="tabs-list"]')
        ?.getAttribute("data-variant"),
    ).toBe("line");
  });
});

describe("Tabs orientation (AC-004 / TC-006)", () => {
  // behavior: the root reflects the vertical orientation via data-orientation.
  it("should set data-orientation='vertical' on the root when orientation is vertical", () => {
    const { container } = render(
      <Tabs defaultValue="a" orientation="vertical">
        <TabsList>
          <TabsTrigger value="a">Tab A</TabsTrigger>
        </TabsList>
        <TabsContent value="a">Alpha content</TabsContent>
      </Tabs>,
    );

    const root = container.querySelector('[data-slot="tabs"]');
    expect(root).not.toBeNull();
    expect(root?.getAttribute("data-orientation")).toBe("vertical");
    expect(root?.className ?? "").toMatch(/group\/tabs/);
  });
});
