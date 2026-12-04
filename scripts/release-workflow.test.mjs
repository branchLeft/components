// Holds release.yml to its plain-shell contract: triggers on push to main only,
// no third-party action (the repo's allowed-actions list does not admit one),
// every remote action pinned to a commit SHA, and job permissions no wider than
// the release-PR steps need. Reads the workflow as text.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(path.join(rootDir, '.github/workflows/release.yml'), 'utf8');
// Comment lines are prose for readers, not workflow; the checks below read the rest.
const text = source
  .split('\n')
  .filter((line) => !/^\s*#/.test(line))
  .join('\n');

describe('release.yml', () => {
  it('triggers only on push to main', () => {
    expect(text).toMatch(/^on:\n {2}push:\n {4}branches: \[main\]\n/m);
    expect(text).not.toMatch(/pull_request|workflow_dispatch|tags:/);
  });

  it('uses no changesets/action and pins every remote action to a commit SHA', () => {
    expect(text).not.toMatch(/changesets\/action/);
    const refs = [...text.matchAll(/^\s*(?:- )?uses:\s*(\S+)/gm)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      if (ref.startsWith('./')) continue;
      expect(ref).toMatch(/@[0-9a-f]{40}$/);
    }
  });

  it('grants the job only contents, pull-requests and packages, and the top level read-only', () => {
    expect(text).toMatch(/^permissions:\n {2}contents: read\n/m);
    const job = text.slice(text.indexOf('    permissions:'), text.indexOf('    timeout-minutes'));
    expect(job).toMatch(/contents: write/);
    expect(job).toMatch(/pull-requests: write/);
    expect(job).toMatch(/packages: read/);
    expect(job).not.toMatch(/id-token|attestations|checks:/);
  });

  it('versions with the repo script and never publishes or tags', () => {
    expect(text).toMatch(/run: pnpm version-packages/);
    expect(text).not.toMatch(/git tag|git push --tags/);
    expect(text).not.toMatch(/run: .*\bpublish\b/);
  });
});
