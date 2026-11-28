---
'@branchleft/brand-branchleft': patch
'@branchleft/brand-publicpress': patch
---

The fonts now come from declared npm dependencies (`@fontsource-variable/*`, `@fontsource/*`) instead of committed copies, so Dependabot and an SBOM track them. The `./fonts/*` export keeps its paths and file names; each family's `OFL.txt` is now its font package's `LICENSE`. brand-branchleft's files are now the packages' latin subsets: the arrow, dagger, per-mille and typographic-space glyphs the earlier copies carried fall back to the next font in the stack.
