# extractFontsPlugin

Emits every font as its own file under `dist/fonts/`, addressed by a
plain relative `url()` from the brand's stylesheet — Vite's library mode
always base64-inlines assets regardless of `assetsInlineLimit` (its docs
say so; confirmed by testing `0` directly, which made no difference).
There is no library-mode "don't inline" switch to reach for.

Runs in `writeBundle` (once the real files exist on disk — NOT
`generateBundle`, where the CSS chunk isn't in the bundle map yet in lib
mode), reading the written CSS back and replacing each inlined font
`url()` with a real relative path, in declaration order, to a font file
copied alongside it. Filenames aren't content-hashed — a font's bytes
never change between releases — so an unrelated colour/spacing tweak
only touches the stylesheet, never re-fetches untouched font bytes.

Each font's bytes come from the npm font package its brand package declares, or from a vendored copy when `source` is an absolute path, which brand-branchleft uses for all four families.
Every family is SIL OFL 1.1: its package's LICENSE (or LICENSE.txt) ships alongside the woff2
it covers, as dist/fonts/<Family>/OFL.txt. The licence list is derived from
`fonts`, so a new family can't be added to one list and forgotten in the
other, and a family drawn from two packages fails the build. Copied here
(not left to package.json's `files: ["dist"]` alone to discover) so a
missing file fails the build loudly instead of silently shipping a font with
no licence text.

A font can instead be vendored: give `source` as an absolute path, and the family's `OFL.txt` beside it is shipped. A family can be several files (a latin subset plus supplements, each declared with its own `unicode-range`); they share one directory and one package.
