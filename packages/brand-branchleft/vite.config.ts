import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { extractFontsPlugin, type FontFile } from '../build-fonts/src/extractFontsPlugin';
import path from 'path';

// The four font families this package ships (see fonts.css), in the exact
// order their @font-face rules declare them there — `extractFontsPlugin`
// below relies on that order to match each base64 data URI Vite produces
// back to the real source file it came from.
const FONT_FILES: FontFile[] = [
  {
    dest: 'Syne/Syne-VariableFont_wght-latin-ext.woff2',
    source: '@fontsource-variable/syne/files/syne-latin-ext-wght-normal.woff2',
  },
  {
    dest: 'Syne/Syne-VariableFont_wght.woff2',
    source: '@fontsource-variable/syne/files/syne-latin-wght-normal.woff2',
  },
  {
    dest: 'SpaceGrotesk/SpaceGrotesk-VariableFont_wght-latin-ext.woff2',
    source: '@fontsource-variable/space-grotesk/files/space-grotesk-latin-ext-wght-normal.woff2',
  },
  {
    dest: 'SpaceGrotesk/SpaceGrotesk-VariableFont_wght.woff2',
    source: '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
  },
  {
    dest: 'RobotoMono/RobotoMono-VariableFont_wght-latin-ext.woff2',
    source: '@fontsource-variable/roboto-mono/files/roboto-mono-latin-ext-wght-normal.woff2',
  },
  {
    dest: 'RobotoMono/RobotoMono-VariableFont_wght.woff2',
    source: '@fontsource-variable/roboto-mono/files/roboto-mono-latin-wght-normal.woff2',
  },
  {
    dest: 'RobotoMono/RobotoMono-Italic-VariableFont_wght-latin-ext.woff2',
    source: '@fontsource-variable/roboto-mono/files/roboto-mono-latin-ext-wght-italic.woff2',
  },
  {
    dest: 'RobotoMono/RobotoMono-Italic-VariableFont_wght.woff2',
    source: '@fontsource-variable/roboto-mono/files/roboto-mono-latin-wght-italic.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Regular-Complete.woff2',
    source: '@ibm/plex-sans/fonts/complete/woff2/IBMPlexSans-Regular.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Regular-Pi.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Regular-Pi.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Regular.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Regular-Latin1.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Italic-Complete.woff2',
    source: '@ibm/plex-sans/fonts/complete/woff2/IBMPlexSans-Italic.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Italic-Pi.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Italic-Pi.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Italic.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Italic-Latin1.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Medium-Complete.woff2',
    source: '@ibm/plex-sans/fonts/complete/woff2/IBMPlexSans-Medium.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Medium-Pi.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Medium-Pi.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-Medium.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-Medium-Latin1.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-SemiBold-Complete.woff2',
    source: '@ibm/plex-sans/fonts/complete/woff2/IBMPlexSans-SemiBold.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-SemiBold-Pi.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-SemiBold-Pi.woff2',
  },
  {
    dest: 'IBMPlexSans/IBMPlexSans-SemiBold.woff2',
    source: '@ibm/plex-sans/fonts/split/woff2/IBMPlexSans-SemiBold-Latin1.woff2',
  },
];

export default defineConfig({
  plugins: [
    react(),
    extractFontsPlugin({
      fonts: FONT_FILES,
      resolveFrom: __dirname,
      cssName: 'branchleft.css',
    }),
  ],
  build: {
    lib: {
      // Two entries: `index` is the real JS API. `styles` exists only to
      // pull the branchLeft stylesheet (tokens/fonts/elements) into the
      // build graph so Vite extracts it to dist/branchleft.css (see
      // assetFileNames below) for the `./css` export — it produces a
      // throwaway styles.{js,cjs} chunk that nothing in package.json
      // references. Mirrors @branchleft/components's own vite.config.ts.
      entry: {
        index: path.resolve(__dirname, 'src/index.ts'),
        styles: path.resolve(__dirname, 'src/styles.ts'),
      },
      name: 'branchLeftBrandBranchLeft',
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
        // force it to `branchleft.css` to match the `./css` export in
        // package.json.
        assetFileNames: 'branchleft.[ext]',
      },
    },
  },
});
