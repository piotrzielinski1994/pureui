import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/select/select";

const meta = {
  title: "Components/Select",
  component: Select,
  tags: ["autodocs"],
} satisfies Meta<typeof Select>;

export default meta;

type Story = StoryObj<typeof meta>;

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

export const Default: Story = {
  render: (args) => (
    <Select defaultValue="GET" {...args}>
      <SelectTrigger className="w-32" aria-label="HTTP method">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {METHODS.map((method) => (
          <SelectItem key={method} value={method}>
            {method}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
};

export const PlaceholderAndGroups: Story = {
  render: (args) => (
    <Select {...args}>
      <SelectTrigger className="w-48" aria-label="Database">
        <SelectValue placeholder="Pick a database" />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectGroup>
          <SelectLabel>SQL</SelectLabel>
          <SelectItem value="postgres">PostgreSQL</SelectItem>
          <SelectItem value="mysql">MySQL</SelectItem>
          <SelectItem value="sqlite">SQLite</SelectItem>
        </SelectGroup>
        <SelectSeparator />
        <SelectGroup>
          <SelectLabel>NoSQL</SelectLabel>
          <SelectItem value="mongo">MongoDB</SelectItem>
          <SelectItem value="redis" disabled>
            Redis (unsupported)
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
};

export const Small: Story = {
  render: (args) => (
    <Select defaultValue="POST" {...args}>
      <SelectTrigger size="sm" className="w-28" aria-label="HTTP method">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {METHODS.map((method) => (
          <SelectItem key={method} value={method}>
            {method}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
};

export const Disabled: Story = {
  render: (args) => (
    <Select defaultValue="GET" disabled {...args}>
      <SelectTrigger className="w-32" aria-label="HTTP method">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="GET">GET</SelectItem>
      </SelectContent>
    </Select>
  ),
};
