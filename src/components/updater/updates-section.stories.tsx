import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { UpdatesSection } from "@/components/updater/updates-section";
import { createNoopUpdateController } from "@/lib/updater/update-controller";

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const meta = {
  title: "Components/UpdatesSection",
  component: UpdatesSection,
  tags: ["autodocs"],
  args: {
    controller: createNoopUpdateController(),
    getVersion: () => delay(300).then(() => "1.4.2"),
    sink: {
      present: fn(() => ({
        progress: fn(),
        installing: fn(),
        failed: fn(),
      })),
    },
    notify: { info: fn(), error: fn() },
  },
  argTypes: {
    controller: { control: false },
    getVersion: { control: false },
    sink: { control: false },
    notify: { control: false },
  },
} satisfies Meta<typeof UpdatesSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const UpToDate: Story = {};

export const UpdateAvailable: Story = {
  args: {
    controller: {
      check: () =>
        delay(800).then(() => ({
          version: "1.5.0",
          downloadAndInstall: () => Promise.resolve(),
          relaunch: () => Promise.resolve(),
        })),
    },
  },
};

export const CheckFails: Story = {
  args: {
    controller: {
      check: () => delay(800).then(() => Promise.reject(new Error("offline"))),
    },
  },
};
