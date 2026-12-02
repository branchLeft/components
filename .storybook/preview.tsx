import * as React from 'react';
import type { Preview } from '@storybook/react';

const preview: Preview = {
  parameters: {
    actions: { argTypesRegex: '^on[A-Z].*' },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
  // Brand-neutral colour-mode toolbar: only affects stories that load a brand
  // stylesheet keyed on `data-theme`.
  globalTypes: {
    theme: {
      description: 'Colour mode (only affects stories that load a brand stylesheet)',
      defaultValue: 'dark',
      toolbar: {
        icon: 'mirror',
        items: [
          { value: 'dark', title: 'Dark' },
          { value: 'light', title: 'Light' },
        ],
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story, context) => {
      document.documentElement.setAttribute('data-theme', context.globals.theme ?? 'dark');
      return React.createElement(Story);
    },
  ],
};

export default preview;
