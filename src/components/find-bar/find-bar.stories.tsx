import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  FindBar,
  FindBarClose,
  FindBarCount,
  FindBarInput,
  FindBarNext,
  FindBarPrevious,
} from "@/components/find-bar/find-bar";

const WORDS = ["ada", "lovelace", "ada", "byron", "augusta", "ada"];

function Workshop() {
  const [query, setQuery] = useState("ada");
  const [active, setActive] = useState(1);
  const total =
    query.length === 0
      ? 0
      : WORDS.filter((word) => word.includes(query)).length;
  const step = (delta: number) => {
    if (total === 0) {
      return;
    }
    setActive((current) => ((current - 1 + delta + total) % total) + 1);
  };
  return (
    <section className="w-[36rem] border bg-muted/30">
      <FindBar
        query={query}
        onQueryChange={(next) => {
          setQuery(next);
          setActive(1);
        }}
        activeIndex={total === 0 ? 0 : Math.min(active, total)}
        total={total}
        onNext={() => step(1)}
        onPrev={() => step(-1)}
        onClose={() => setQuery("")}
        onSubmit={(backwards) => step(backwards ? -1 : 1)}
      >
        <FindBarInput autoFocus={false} />
        <FindBarCount />
        <FindBarPrevious />
        <FindBarNext />
        <FindBarClose />
      </FindBar>
    </section>
  );
}

const meta = {
  title: "Components/FindBar",
  component: Workshop,
  tags: ["autodocs"],
} satisfies Meta<typeof Workshop>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
