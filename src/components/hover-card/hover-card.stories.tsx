import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/hover-card/hover-card";

function Workshop() {
  return (
    <HoverCard openDelay={100}>
      <HoverCardTrigger asChild>
        <span className="font-mono text-xs text-amber-500">
          {"{{BASE_URL}}"}
        </span>
      </HoverCardTrigger>
      <HoverCardContent className="font-mono text-xs">
        https://api.example.com
      </HoverCardContent>
    </HoverCard>
  );
}

const meta = {
  title: "Components/HoverCard",
  component: Workshop,
  tags: ["autodocs"],
} satisfies Meta<typeof Workshop>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
