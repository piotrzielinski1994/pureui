import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/tabs/tabs";

const meta = {
  title: "Components/Tabs",
  component: Tabs,
  tags: ["autodocs"],
  args: {
    defaultValue: "params",
  },
  argTypes: {
    orientation: {
      control: "select",
      options: ["horizontal", "vertical"],
    },
  },
} satisfies Meta<typeof Tabs>;

export default meta;

type Story = StoryObj<typeof meta>;

function Panels({ variant }: { variant?: "default" | "line" }) {
  return (
    <>
      <TabsList variant={variant}>
        <TabsTrigger value="params">Params</TabsTrigger>
        <TabsTrigger value="headers">Headers</TabsTrigger>
        <TabsTrigger value="body">Body</TabsTrigger>
        <TabsTrigger value="auth" disabled>
          Auth
        </TabsTrigger>
      </TabsList>
      <TabsContent value="params" className="p-2 text-sm">
        Query parameters
      </TabsContent>
      <TabsContent value="headers" className="p-2 text-sm">
        Request headers
      </TabsContent>
      <TabsContent value="body" className="p-2 text-sm">
        Request body
      </TabsContent>
    </>
  );
}

export const Default: Story = {
  render: (args) => (
    <Tabs {...args}>
      <Panels />
    </Tabs>
  ),
};

export const Line: Story = {
  render: (args) => (
    <Tabs {...args}>
      <Panels variant="line" />
    </Tabs>
  ),
};

export const Vertical: Story = {
  args: { orientation: "vertical" },
  render: (args) => (
    <Tabs {...args}>
      <Panels variant="line" />
    </Tabs>
  ),
};
