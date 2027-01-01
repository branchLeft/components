# Contributing to branchLeft/components

This repo follows the [org-wide contribution guide](https://github.com/branchLeft/.github/blob/main/CONTRIBUTING.md) — fork, branch, PR, squash-merge, one required review. This file covers what's specific to `components`.

## Prerequisites

- Node version pinned in [.nvmrc](.nvmrc) — run `nvm use` before anything else.
- [pnpm](https://pnpm.io) as the package manager.

## Setup

```bash
nvm use
pnpm install --frozen-lockfile
```

## Checks CI runs on every PR

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs the pre-commit hooks (Prettier and ESLint, with Vitest skipped), then the commands below, fanning out across all three packages under `packages/`. It also runs the Python tests for the release workflow and the Storybook accessibility check, and a separate `changeset-gate` job runs on pull requests.

```bash
pnpm type-check
pnpm test:unit
pnpm test:scripts   # the publish-selection logic under scripts/
pnpm build
pnpm build:storybook
```

## Pre-commit hooks

This repo uses [pre-commit](https://pre-commit.com) (config in [.pre-commit-config.yaml](.pre-commit-config.yaml)) to run formatting, linting, and unit tests automatically on `git commit`:

```bash
pip install pre-commit   # or: brew install pre-commit
pre-commit install
```

If a hook fails, it usually auto-fixes the issue (Prettier, whitespace) — re-stage and commit again. For lint/test failures you'll need to fix the reported issue yourself.

## Component conventions

See [CLAUDE.md](CLAUDE.md) for authorship conventions (file layout, styling boundaries, accessibility, TypeScript strictness) — worth a skim before adding or changing a component.

## Publishing

Don't run `pnpm publish` locally — releases are cut by CI when a release pull request merges to `main`. See [the usage guide](docs/usage.md#release).
