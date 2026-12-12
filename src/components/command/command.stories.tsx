import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileIcon, SettingsIcon, SunMoonIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/button/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/command/command";

const meta = {
  title: "Components/Command",
  component: Command,
  tags: ["autodocs"],
} satisfies Meta<typeof Command>;

export default meta;

type Story = StoryObj<typeof meta>;

function Items() {
  return (
    <>
      <CommandInput placeholder="Search…" />
      <CommandList>
        <CommandEmpty>No results</CommandEmpty>
        <CommandGroup heading="Requests">
          <CommandItem>
            <FileIcon />
            <span>GET /users</span>
          </CommandItem>
          <CommandItem>
            <FileIcon />
            <span>POST /users</span>
          </CommandItem>
          <CommandItem disabled>
            <FileIcon />
            <span>DELETE /users/:id</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Settings">
          <CommandItem>
            <SunMoonIcon />
            <span>Toggle theme</span>
            <CommandShortcut>⌘T</CommandShortcut>
          </CommandItem>
          <CommandItem>
            <SettingsIcon />
            <span>Open settings</span>
            <CommandShortcut>⌘,</CommandShortcut>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </>
  );
}

export const Inline: Story = {
  render: (args) => (
    <Command {...args} className="w-96 border">
      <Items />
    </Command>
  ),
};

function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open command dialog
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} loop>
        <Items />
      </CommandDialog>
    </>
  );
}

export const InDialog: Story = {
  render: () => <DialogDemo />,
};
