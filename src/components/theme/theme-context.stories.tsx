import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { Button } from "@/components/button/button";
import {
  ThemeProvider,
  useTheme,
  useThemeToggle,
} from "@/components/theme/theme-context";
import type { ThemeMode } from "@/lib/theme/effective-mode";

type Colors = { light: Record<string, string>; dark: Record<string, string> };

const identity = (colors: Colors) => colors;
const noop = () => {};

function ThemeStatus({ notify }: { notify: (message: string) => void }) {
  const { mode, effectiveMode } = useTheme();
  const toggle = useThemeToggle(notify);
  return (
    <div className="flex w-80 flex-col gap-3 border bg-background p-4 text-foreground">
      <p className="text-sm">
        Mode: <span className="font-mono">{mode}</span>
      </p>
      <p className="text-sm">
        Effective: <span className="font-mono">{effectiveMode}</span>
      </p>
      <Button variant="outline" onClick={toggle}>
        Cycle theme
      </Button>
    </div>
  );
}

function ThemeDemo({ initialMode }: { initialMode: ThemeMode }) {
  const [mode, setMode] = useState<ThemeMode>(initialMode);
  const [colors, setColors] = useState<Colors>({ light: {}, dark: {} });
  const [message, setMessage] = useState("");

  useEffect(() => () => document.documentElement.classList.remove("dark"), []);

  return (
    <ThemeProvider
      mode={mode}
      colors={colors}
      setMode={setMode}
      setColors={setColors}
      computeEffectiveColors={identity}
      applyVars={noop}
    >
      <div className="flex flex-col gap-2">
        <ThemeStatus notify={setMessage} />
        <p className="text-xs text-muted-foreground">{message}</p>
      </div>
    </ThemeProvider>
  );
}

const meta = {
  title: "Components/ThemeProvider",
  component: ThemeDemo,
  tags: ["autodocs"],
  args: {
    initialMode: "light",
  },
  argTypes: {
    initialMode: {
      control: "select",
      options: ["light", "dark", "system"],
    },
  },
} satisfies Meta<typeof ThemeDemo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Light: Story = {};

export const Dark: Story = {
  args: { initialMode: "dark" },
};

export const System: Story = {
  args: { initialMode: "system" },
};
