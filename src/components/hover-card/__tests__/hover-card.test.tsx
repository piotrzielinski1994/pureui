import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/index";

describe("HoverCard (R1 AC-012)", () => {
  // behavior: TC-021
  it("should render square popover-themed content if the card is open", () => {
    render(
      <HoverCard open>
        <HoverCardTrigger>token</HoverCardTrigger>
        <HoverCardContent>resolved value</HoverCardContent>
      </HoverCard>,
    );

    const content = screen.getByText("resolved value");
    const classes = content.className;
    expect(classes).not.toMatch(/(^|\s)rounded-/);
    expect(content).toHaveClass(
      "bg-popover",
      "text-popover-foreground",
      "border",
    );
  });
});
