import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { extractFontsPlugin } from '../build-fonts/src/extractFontsPlugin';
import path from 'path';

// Font families, in the order their @font-face rules declare them in
// styles/fonts.css; extractFontsPlugin matches data URIs by that order.
const FONT_FILES = [
  'Jost/Jost-Variable.woff2',
  'Jost/Jost-Italic-Variable.woff2',
  'CourierPrime/CourierPrime-Regular.woff2',
  'CourierPrime/CourierPrime-Italic.woff2',
  'CourierPrime/CourierPrime-Bold.woff2',
  'CourierPrime/CourierPrime-BoldItalic.woff2',
];

export default defineConfig({
  plugins: [
    react(),
    extractFontsPlugin({
      fontsDir: path.resolve(__dirname, 'src/styles/fonts'),
      fontFiles: FONT_FILES,
      cssName: 'publicpress.css',
    }),
  ],
  build: {
    lib: {
      // `styles` entry only bundles fonts into dist/publicpress.css.
      entry: {
        index: path.resolve(__dirname, 'src/index.ts'),
        styles: path.resolve(__dirname, 'src/styles.ts'),
      },
      name: 'branchLeftBrandPublicPress',
      fileName: (format, entryName) => `${entryName}.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rollupOptions: {
      // Externalise every subpath of react/react-dom (including
      // `react/jsx-runtime`) so consumers use their own React copy. Bundling
      // `react/jsx-runtime` inline breaks React 19 consumers because the
      // inlined helper reads React 18 internals.
      external: [/^react(\/.*)?$/, /^react-dom(\/.*)?$/],
      output: {
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM',
        },
        // Only one CSS asset is ever produced (from the `styles` entry) —
        // force it to `publicpress.css` to match the `./css` export in
        // package.json.
        assetFileNames: 'publicpress.[ext]',
      },
    },
  },
});
