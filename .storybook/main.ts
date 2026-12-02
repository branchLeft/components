import path from 'path';
import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: [
    '../packages/*/src/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    // Lives outside every package so no tsconfig applies to it: the only
    // thing that makes its JSX compile is the esbuild setting below.
    './probes/*.stories.tsx',
  ],
  addons: [
    '@storybook/addon-links',
    '@storybook/addon-essentials',
    '@storybook/addon-interactions',
    '@storybook/addon-a11y',
  ],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  docs: {
    autodocs: 'tag',
  },
  async viteFinal(viteConfig) {
    // Force the automatic JSX runtime: esbuild finds no tsconfig.json at the
    // repo root, so files under `.storybook/` would otherwise get the classic
    // runtime and throw `React is not defined`.
    viteConfig.esbuild = {
      ...viteConfig.esbuild,
      jsx: 'automatic',
    };

    // Alias every workspace package to its source, not its stale dist/.
    viteConfig.resolve ??= {};
    viteConfig.resolve.alias = {
      ...viteConfig.resolve.alias,
      '@branchleft/components': path.resolve(__dirname, '../packages/components/src/index.ts'),
      '@branchleft/brand-branchleft': path.resolve(
        __dirname,
        '../packages/brand-branchleft/src/index.ts'
      ),
      '@branchleft/brand-publicpress': path.resolve(
        __dirname,
        '../packages/brand-publicpress/src/index.ts'
      ),
    };
    return viteConfig;
  },
};
export default config;
