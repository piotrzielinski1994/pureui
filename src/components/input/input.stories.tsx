import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "@/components/input/input";

const meta = {
  title: "Components/Input",
  component: Input,
  tags: ["autodocs"],
  args: {
    placeholder: "Type here…",
  },
  decorators: [
    (Story) => (
      <div className="w-72">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Input>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithValue: Story = {
  args: { defaultValue: "https://api.example.com/users" },
};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: "Read only" },
};

export const Invalid: Story = {
  args: { "aria-invalid": true, defaultValue: "not-a-url" },
};

export const File: Story = {
  args: { type: "file" },
};
