import type { Meta, StoryObj } from "@storybook/react-vite";
import { toast } from "sonner";
import { Button } from "@/components/button/button";
import { Toaster } from "@/components/toaster/toaster";

const meta = {
  title: "Components/Toaster",
  component: Toaster,
  tags: ["autodocs"],
  render: (args) => (
    <div className="flex gap-2">
      <Button variant="outline" onClick={() => toast("Saved")}>
        Toast
      </Button>
      <Button variant="outline" onClick={() => toast.error("Update failed")}>
        Error toast
      </Button>
      <Toaster {...args} />
    </div>
  ),
} satisfies Meta<typeof Toaster>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
