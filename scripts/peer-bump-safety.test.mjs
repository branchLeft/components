// Proves a components MINOR bump cannot force a brand package to 1.0.0.
// Uses the Changesets functions the CLI calls.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assembleReleasePlan from '@changesets/assemble-release-plan';
import { parse as parseChangesetsConfig } from '@changesets/config';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The two Changesets packages this test imports are pinned exactly at the
// versions @changesets/cli resolves. The config's experimental option is read
// by both, so a caret range here could drift from the CLI's copy.
const CLI_DEPENDENCIES = ['@changesets/assemble-release-plan', '@changesets/config'];

function versionResolvedByCli(name) {
  const cliRequire = createRequire(path.join(rootDir, 'node_modules/@changesets/cli/package.json'));
  return JSON.parse(readFileSync(cliRequire.resolve(`${name}/package.json`), 'utf8')).version;
}

function readPackageJson(dir) {
  return JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
}

function buildPackagesFixture() {
  const componentsDir = path.join(rootDir, 'packages/components');
  const branchLeftDir = path.join(rootDir, 'packages/brand-branchleft');
  const publicPressDir = path.join(rootDir, 'packages/brand-publicpress');

  return {
    root: { dir: rootDir, packageJson: readPackageJson(rootDir) },
    packages: [
      { dir: componentsDir, packageJson: readPackageJson(componentsDir) },
      { dir: branchLeftDir, packageJson: readPackageJson(branchLeftDir) },
      { dir: publicPressDir, packageJson: readPackageJson(publicPressDir) },
    ],
  };
}

function buildConfig(packages) {
  const rawConfig = JSON.parse(readFileSync(path.join(rootDir, '.changeset/config.json'), 'utf8'));
  return parseChangesetsConfig(rawConfig, packages);
}

/** Runs the real release-plan assembly for one synthetic `@branchleft/components` bump. */
function planFor(bumpType) {
  const packages = buildPackagesFixture();
  const config = buildConfig(packages);
  const changesets = [
    {
      id: 'peer-bump-safety-probe',
      summary: 'Probe changeset — never written to disk.',
      releases: [{ name: '@branchleft/components', type: bumpType }],
    },
  ];
  return assembleReleasePlan(changesets, packages, config, undefined, undefined);
}

const BRAND_PACKAGES = ['@branchleft/brand-branchleft', '@branchleft/brand-publicpress'];

describe('a components version bump and the brand packages', () => {
  it('leaves both brand packages unreleased (or "none") on a components PATCH', () => {
    const plan = planFor('patch');
    for (const name of BRAND_PACKAGES) {
      const release = plan.releases.find((r) => r.name === name);
      expect(release === undefined || release.type === 'none').toBe(true);
    }
  });

  it('never bumps either brand package to 1.0.0 on a components MINOR', () => {
    const plan = planFor('minor');
    for (const name of BRAND_PACKAGES) {
      const release = plan.releases.find((r) => r.name === name);
      // Absent, or released at some non-major type, is fine — what must
      // never happen is Changesets deciding this is a "major" release for
      // the brand package, which is what actually produces a 1.0.0.
      expect(release?.type).not.toBe('major');
    }
  });

  it('does bump both brand packages to major on a components MAJOR (the escape hatch must still work)', () => {
    const plan = planFor('major');
    for (const name of BRAND_PACKAGES) {
      const release = plan.releases.find((r) => r.name === name);
      expect(release?.type).toBe('major');
    }
  });

  it('pins the Changesets CLI exactly at the root, at the version the lockfile resolves', () => {
    const root = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    expect(root.devDependencies['@changesets/cli']).toBe(versionResolvedByCli('@changesets/cli'));
  });

  it('keeps the imported Changesets packages on the major the CLI resolves (no major bump under DEP-3)', () => {
    const root = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    for (const name of CLI_DEPENDENCIES) {
      const declaredMajor = root.devDependencies[name].replace(/^\^/, '').split('.')[0];
      const resolvedMajor = versionResolvedByCli(name).split('.')[0];
      expect(declaredMajor).toBe(resolvedMajor);
    }
  });
});
