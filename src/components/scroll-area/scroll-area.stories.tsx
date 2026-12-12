import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScrollArea } from "@/components/scroll-area/scroll-area";

const meta = {
  title: "Components/ScrollArea",
  component: ScrollArea,
  tags: ["autodocs"],
  args: {
    className: "h-64 w-72 border",
  },
} satisfies Meta<typeof ScrollArea>;

export default meta;

type Story = StoryObj<typeof meta>;

const ROWS = Array.from({ length: 50 }, (_, index) => `Request ${index + 1}`);

export const Vertical: Story = {
  render: (args) => (
    <ScrollArea {...args}>
      <ul className="p-2 text-sm">
        {ROWS.map((row) => (
          <li key={row} className="py-1">
            {row}
          </li>
        ))}
      </ul>
    </ScrollArea>
  ),
};

export const Horizontal: Story = {
  args: { horizontal: true },
  render: (args) => (
    <ScrollArea {...args}>
      <ul className="p-2 text-sm whitespace-nowrap">
        {ROWS.map((row) => (
          <li key={row} className="py-1">
            {`GET https://api.example.com/v1/organizations/acme/projects/${row.toLowerCase().replace(" ", "-")}/environments/production`}
          </li>
        ))}
      </ul>
    </ScrollArea>
  ),
};
