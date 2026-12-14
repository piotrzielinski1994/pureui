import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  TokenSuggestion,
  TokenSuggestionName,
  TokenSuggestionSource,
  TokenSuggestions,
} from "@/components/token-suggestions/token-suggestions";

const ITEMS = [
  { name: "BASE_URL", source: "Collection", className: "text-sky-500" },
  { name: "process.env.HOST", source: ".env", className: "text-amber-500" },
  {
    name: "process.env.TOKEN",
    source: "api/.env",
    className: "text-amber-500",
  },
  { name: "now", source: "", className: "text-violet-500" },
];

function Workshop() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [picked, setPicked] = useState("");
  return (
    <section className="relative w-72 font-mono text-xs">
      <p className="border px-2 py-1">{picked || "Pick a token"}</p>
      <TokenSuggestions activeIndex={activeIndex} onActivate={setActiveIndex}>
        {ITEMS.map((item, index) => (
          <TokenSuggestion
            key={item.name}
            index={index}
            onPick={() => setPicked(item.name)}
          >
            <TokenSuggestionName className={item.className}>
              {item.name}
            </TokenSuggestionName>
            <TokenSuggestionSource>{item.source}</TokenSuggestionSource>
          </TokenSuggestion>
        ))}
      </TokenSuggestions>
    </section>
  );
}

const meta = {
  title: "Components/TokenSuggestions",
  component: Workshop,
  tags: ["autodocs"],
} satisfies Meta<typeof Workshop>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
