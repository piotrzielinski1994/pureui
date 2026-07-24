import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  tabsListVariants,
} from "@/components/tabs/tabs";

// R16 AC-004 / TC-005 + TC-006. Renders the hoisted Tabs set under jsdom and
// asserts observable output: the active content shown, the data-slot/
// data-variant/data-orientation attributes, and the tabsListVariants cva output.

describe("Tabs render + line variant (AC-004 / TC-005)", () => {
  // behavior: only the active tab's content is shown.
  it("should show the active tab's content when rendered with a defaultValue", () => {
    render(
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
  });

  // behavior: the tabs-list slot carries data-variant="line".
  it("should mark the tabs-list slot with data-variant='line' when variant='line'", () => {
    const { container } = render(
      <Tabs defaultValue="a">
        <TabsList variant="line">
          <TabsTrigger value="a">Tab A</TabsTrigger>
        </TabsList>
        <TabsContent value="a">Alpha content</TabsContent>
      </Tabs>,
    );

    const list = container.querySelector('[data-slot="tabs-list"]');
    expect(list).not.toBeNull();
    expect(list?.getAttribute("data-variant")).toBe("line");
  });

  // behavior: the tabsListVariants cva yields the line classes and, by default, bg-muted.
  it("should yield bg-transparent/gap-1 for the line variant and bg-muted by default", () => {
    const lineClasses = tabsListVariants({ variant: "line" });
    expect(lineClasses).toMatch(/\bbg-transparent\b/);
    expect(lineClasses).toMatch(/\bgap-1\b/);
    expect(lineClasses).not.toMatch(/\bbg-muted\b/);

    const defaultClasses = tabsListVariants();
    expect(defaultClasses).toMatch(/\bbg-muted\b/);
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
