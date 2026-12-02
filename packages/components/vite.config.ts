import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      // `styles` entry only bundles component CSS into dist/index.css.
      entry: {
        index: path.resolve(__dirname, 'src/index.ts'),
        styles: path.resolve(__dirname, 'src/styles.ts'),
      },
      name: 'branchLeftComponents',
      fileName: (format, entryName) => `${entryName}.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rollupOptions: {
      // Externalise react/react-dom and their subpaths so consumers use their
      // own React copy; bundling jsx-runtime breaks React 19 consumers.
      external: [
        /^react(\/.*)?$/,
        /^react-dom(\/.*)?$/,
        /^framer-motion(\/.*)?$/,
        /^lucide-react(\/.*)?$/,
      ],
      output: {
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM',
        },
        // Only one CSS asset is ever produced (from the `styles` entry) —
        // force it to `index.css` to match the `./css` export in package.json.
        assetFileNames: 'index.[ext]',
      },
    },
  },
});
