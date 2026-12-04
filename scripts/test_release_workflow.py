"""Holds .github/workflows/release.yml to its plain-shell contract.

Triggers on push to main only, no third-party action (the repo's allowed-actions
list does not admit one), every remote action pinned to a commit SHA, job
permissions no wider than the release-PR steps need, and no tag or publish step.
Reads the workflow as text so it needs only the standard library.
"""

from __future__ import annotations

import re
import unittest
from pathlib import Path

WORKFLOW = Path(__file__).resolve().parents[1] / ".github" / "workflows" / "release.yml"
SHA_PIN = re.compile(r"@[0-9a-f]{40}$")
USES = re.compile(r"^\s*(?:- )?uses:\s*(\S+)", re.MULTILINE)


def code_lines(source: str) -> str:
    """Workflow text without comment lines; comments are prose for readers."""
    return "\n".join(line for line in source.splitlines() if not line.lstrip().startswith("#"))


class ReleaseWorkflowTest(unittest.TestCase):
    source: str
    code: str

    @classmethod
    def setUpClass(cls) -> None:
        cls.source = WORKFLOW.read_text(encoding="utf-8")
        cls.code = code_lines(cls.source)

    def test_triggers_only_on_push_to_main(self) -> None:
        self.assertRegex(self.code, r"(?m)^on:\n {2}push:\n {4}branches: \[main\]\n")
        for forbidden in ("pull_request", "workflow_dispatch", "tags:"):
            self.assertNotIn(forbidden, self.code)

    def test_no_changesets_action_and_every_remote_action_pinned(self) -> None:
        self.assertNotIn("changesets/action", self.code)
        refs = [match.group(1) for match in USES.finditer(self.code)]
        self.assertTrue(refs, "expected at least one uses: line")
        for ref in refs:
            if ref.startswith("./"):
                continue
            self.assertRegex(ref, SHA_PIN, f"{ref} is not pinned to a commit SHA")

    def test_top_level_read_only_and_job_scoped_write(self) -> None:
        self.assertRegex(self.code, r"(?m)^permissions:\n {2}contents: read\n")
        start = self.code.index("    permissions:")
        end = self.code.index("    timeout-minutes")
        job = self.code[start:end]
        self.assertIn("contents: write", job)
        self.assertIn("pull-requests: write", job)
        self.assertIn("packages: read", job)
        for extra in ("id-token", "attestations", "checks:"):
            self.assertNotIn(extra, job)

    def test_versions_with_repo_script_and_never_tags_or_publishes(self) -> None:
        self.assertIn("run: pnpm version-packages", self.code)
        self.assertNotRegex(self.code, r"git tag|git push --tags")
        self.assertNotRegex(self.code, r"run: .*\bpublish\b")


if __name__ == "__main__":
    unittest.main()
