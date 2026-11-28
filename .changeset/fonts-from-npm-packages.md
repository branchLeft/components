---
'@branchleft/brand-branchleft': patch
'@branchleft/brand-publicpress': patch
---

The fonts now come from declared npm dependencies (`@fontsource-variable/*`, `@fontsource/*`, and `@ibm/plex-sans` for IBM Plex Sans) instead of committed copies, so Dependabot and an SBOM track them. The `./fonts/*` export keeps every path and file name; each family's `OFL.txt` is now its font package's licence file. brand-branchleft's faces are now several files each, with a `unicode-range`, so a browser fetches the extra files only for the characters that need them; the new files sit beside the old ones under `dist/fonts/`. Every codepoint the old IBM Plex Sans files had is kept. Syne, Space Grotesk and Roboto Mono lose a few punctuation and arrow codepoints their packages do not carry (the list is in `branchleft.glyph-coverage.test.ts`); those fall back to the next font in the stack.
