import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { extractFontsPlugin, type FontFile } from '../build-fonts/src/extractFontsPlugin';
import path from 'path';

// The two font families this package ships (see styles/fonts.css), in the
// exact order their @font-face rules declare them there —
// `extractFontsPlugin` below relies on that order to match each base64 data
// URI Vite produces back to the real source file it came from.
const FONT_FILES: FontFile[] = [
  {
    dest: 'Jost/Jost-Variable.woff2',
    source: '@fontsource-variable/jost/files/jost-latin-wght-normal.woff2',
  },
  {
    dest: 'Jost/Jost-Italic-Variable.woff2',
    source: '@fontsource-variable/jost/files/jost-latin-wght-italic.woff2',
  },
  {
    dest: 'CourierPrime/CourierPrime-Regular.woff2',
    source: '@fontsource/courier-prime/files/courier-prime-latin-400-normal.woff2',
  },
  {
    dest: 'CourierPrime/CourierPrime-Italic.woff2',
    source: '@fontsource/courier-prime/files/courier-prime-latin-400-italic.woff2',
  },
  {
    dest: 'CourierPrime/CourierPrime-Bold.woff2',
    source: '@fontsource/courier-prime/files/courier-prime-latin-700-normal.woff2',
  },
  {
    dest: 'CourierPrime/CourierPrime-BoldItalic.woff2',
    source: '@fontsource/courier-prime/files/courier-prime-latin-700-italic.woff2',
  },
];

export default defineConfig({
  plugins: [
    react(),
    extractFontsPlugin({
      fonts: FONT_FILES,
      resolveFrom: __dirname,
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
