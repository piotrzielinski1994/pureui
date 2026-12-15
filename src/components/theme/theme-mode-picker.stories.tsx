import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  ThemeModePicker,
  ThemeModePickerItem,
} from "@/components/theme/theme-mode-picker";
import type { ThemeMode } from "@/lib/theme/effective-mode";

function Workshop({
  initialMode,
  isCustom,
}: {
  initialMode: ThemeMode;
  isCustom: boolean;
}) {
  const [mode, setMode] = useState<ThemeMode>(initialMode);
  return (
    <ThemeModePicker value={mode} onValueChange={setMode}>
      {isCustom ? (
        <>
          <ThemeModePickerItem value="light">Day</ThemeModePickerItem>
          <ThemeModePickerItem value="dark">Night</ThemeModePickerItem>
        </>
      ) : undefined}
    </ThemeModePicker>
  );
}

const meta = {
  title: "Components/ThemeModePicker",
  component: Workshop,
  tags: ["autodocs"],
  args: {
    initialMode: "light",
    isCustom: false,
  },
  argTypes: {
    initialMode: {
      control: "select",
      options: ["light", "dark", "system"],
    },
  },
} satisfies Meta<typeof Workshop>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Light: Story = {};

export const Dark: Story = {
  args: { initialMode: "dark" },
};

export const System: Story = {
  args: { initialMode: "system" },
};

export const CustomItems: Story = {
  args: { initialMode: "dark", isCustom: true },
};
