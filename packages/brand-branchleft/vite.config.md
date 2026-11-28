# vite.config.ts notes

## `extractFontsPlugin`

The plugin runs in `writeBundle`, once the real files exist on disk. It cannot run in `generateBundle`: in library mode the CSS chunk is not in the bundle map yet at that point. It reads the written CSS back and replaces each inlined font `url()` with a real relative path, in declaration order, to a font file copied alongside it.

Filenames are not content-hashed, because a font's bytes never change between releases. An unrelated colour or spacing tweak therefore only touches `branchleft.css` and never makes consumers re-fetch untouched font bytes.

The font bytes are not committed. Each family comes from an npm font package declared in `package.json` (`@fontsource-variable/*` and `@fontsource/*`), resolved by module specifier, so Dependabot and an SBOM see them. `FONT_FILES` pairs each public `dist/fonts/<Family>/<File>.woff2` path (the `./fonts/*` export's contract, which the website imports from) with the package file it is copied from. Each family's `OFL.txt` is its package's `LICENSE`.

Matching is by position, so `src/styles/branchleft.font-hash.test.ts` compares a sha256 of each emitted font against its package file, and checks that `fonts.css` declares the files in `FONT_FILES` order.
