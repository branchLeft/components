# branchLeft components

React components, hooks and brand packages for branchLeft's websites: `@branchleft/components`, `@branchleft/brand-branchleft` and `@branchleft/brand-publicpress`. They hold the shared building blocks of those sites, including the marks and colours of PublicPress, branchLeft's platform for independent journalism.

[Using the packages](docs/usage.md) covers installing and theming them.

## Run and test

Installing needs a GitHub token with `read:packages` in your user-level `~/.npmrc`, because the `@branchleft` packages come from GitHub Packages. Use the Node version in `.nvmrc` and pnpm.

```sh
pnpm install --frozen-lockfile
pnpm type-check
pnpm test:unit
pnpm test:scripts
pnpm build
pnpm build:storybook
```

These are the commands CI runs. `pnpm dev` starts Storybook.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report a security problem privately, as the [security policy](https://github.com/branchLeft/.github/blob/main/SECURITY.md) describes; do not open a public issue.

[MIT](LICENSE). The PublicPress name and marks are trademarks and are not part of that grant.
