import type { Meta, StoryObj } from '@storybook/react';
import { DesignTokensDocs } from '../../../../test-utils/DesignTokensDocs';
import { branchLeftTokens } from './branchLeftTokens';
// Loads the four families so the type specimens render in the real faces,
// not a fallback; fonts.css holds only @font-face rules, no element styles.
import '../styles/fonts.css';

const meta = {
  title: 'Design Tokens/branchLeft',
  component: DesignTokensDocs,
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs'],
  argTypes: {
    // Fixed token fixture, not for editing. Plain-text type/default columns
    // avoid the Controls JSON renderer, which fails colour contrast.
    tokens: {
      control: false,
      table: { type: { summary: 'DesignTokens' }, defaultValue: { summary: 'branchLeftTokens' } },
    },
  },
} satisfies Meta<typeof DesignTokensDocs>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The full branchLeft token set. Entries marked PROVISIONAL are unsettled. */
export const Tokens: Story = {
  args: {
    tokens: branchLeftTokens,
  },
};
