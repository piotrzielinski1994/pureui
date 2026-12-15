import { type ComponentProps, createContext, useContext } from "react";
import { Button, type ButtonProps } from "@/components/button/button";
import type { ThemeMode } from "@/lib/theme/effective-mode";
import { cn } from "@/lib/utils";

type ThemeModePickerProps = Omit<ComponentProps<"fieldset">, "onChange"> & {
  value: ThemeMode;
  onValueChange: (mode: ThemeMode) => void;
};

type ThemeModePickerItemProps = Omit<ButtonProps, "value" | "variant"> & {
  value: ThemeMode;
};

type ThemeModePickerContextValue = Pick<
  ThemeModePickerProps,
  "value" | "onValueChange"
>;

const ThemeModePickerContext =
  createContext<ThemeModePickerContextValue | null>(null);

function useThemeModePicker(): ThemeModePickerContextValue {
  const value = useContext(ThemeModePickerContext);
  if (!value) {
    throw new Error(
      "ThemeModePicker parts must be rendered inside <ThemeModePicker>",
    );
  }
  return value;
}

const THEME_MODES: readonly { value: ThemeMode; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

function ThemeModePicker({
  value,
  onValueChange,
  className,
  children,
  ...props
}: ThemeModePickerProps) {
  return (
    <ThemeModePickerContext.Provider value={{ value, onValueChange }}>
      <fieldset
        aria-label="Theme mode"
        {...props}
        className={cn("flex", className)}
      >
        {children ??
          THEME_MODES.map((mode) => (
            <ThemeModePickerItem key={mode.value} value={mode.value}>
              {mode.label}
            </ThemeModePickerItem>
          ))}
      </fieldset>
    </ThemeModePickerContext.Provider>
  );
}

function ThemeModePickerItem({
  value,
  className,
  onClick,
  ...props
}: ThemeModePickerItemProps) {
  const picker = useThemeModePicker();
  const isActive = picker.value === value;
  return (
    <Button
      type="button"
      aria-pressed={isActive}
      {...props}
      variant={isActive ? "default" : "outline"}
      className={cn(
        "border-0 border-l border-l-border first:border-l-0",
        className,
      )}
      onClick={(event) => {
        onClick?.(event);
        picker.onValueChange(value);
      }}
    />
  );
}

export type { ThemeModePickerItemProps, ThemeModePickerProps };
export { ThemeModePicker, ThemeModePickerItem };
