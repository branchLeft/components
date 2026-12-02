import type { Meta, StoryObj } from '@storybook/react';

// Regression probe: JSX with no `React` import. Compiles only because
// `.storybook/main.ts` forces the automatic JSX runtime.
function JsxRuntimeProbe() {
  return <span>jsx runtime probe (no React import in this file)</span>;
}

const meta = {
  title: 'Internal/JsxRuntimeProbe',
  component: JsxRuntimeProbe,
  // '!dev' hides this probe from the sidebar but keeps it in index.json for
  // scripts/storybook-a11y-check.mjs.
  tags: ['!dev'],
} satisfies Meta<typeof JsxRuntimeProbe>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
