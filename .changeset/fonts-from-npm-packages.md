---
'@branchleft/brand-publicpress': patch
---

Jost and Courier Prime now come from declared npm dependencies (`@fontsource-variable/jost`, `@fontsource/courier-prime`) instead of committed copies, so Dependabot and an SBOM track them. The shipped files are byte-identical and the `./fonts/*` export keeps every path; each family's `OFL.txt` is now its font package's `LICENSE`.
