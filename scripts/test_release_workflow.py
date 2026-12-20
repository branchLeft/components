"""Holds .github/workflows/release.yml to plain shell: the repo's allowed-actions
list admits no third-party action. Reads the workflow as text.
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

    def test_workflow_token_is_read_only_and_every_write_uses_the_app_token(self) -> None:
        self.assertRegex(self.code, r"(?m)^permissions:\n {2}contents: read\n")
        start = self.code.index("    permissions:")
        end = self.code.index("    timeout-minutes")
        job = self.code[start:end]
        self.assertIn("contents: read", job)
        self.assertIn("packages: read", job)
        self.assertNotIn("write", job)
        for extra in ("id-token", "attestations", "checks:", "pull-requests"):
            self.assertNotIn(extra, job)

    def test_the_release_pull_request_is_opened_with_the_app_token(self) -> None:
        self.assertRegex(self.code, r"(?m)^    environment: release-pr$")
        self.assertIn("uses: actions/create-github-app-token@", self.code)
        self.assertIn("app-id: ${{ vars.RELEASE_APP_ID }}", self.code)
        self.assertIn("private-key: ${{ secrets.RELEASE_APP_PRIVATE_KEY }}", self.code)
        self.assertIn("permission-contents: write", self.code)
        self.assertIn("permission-pull-requests: write", self.code)
        self.assertIn("GH_TOKEN: ${{ steps.token.outputs.token }}", self.code)
        self.assertRegex(self.code, r"(?m)^ {10}persist-credentials: false$")
        # GITHUB_TOKEN is kept only for reads: the private registry during the install,
        # and the release-merge detection in cut-tag (read-only, no write).
        self.assertEqual(
            self.code.count("secrets.GITHUB_TOKEN"), 3, "only the install, the read-only detect and the CI wait use GITHUB_TOKEN"
        )
        self.assertIn("node-auth-token: ${{ secrets.GITHUB_TOKEN }}", self.code)

    def test_no_workflow_level_concurrency_so_a_release_cut_is_never_cancelled(self) -> None:
        # A workflow-level group would hold cut-tag too, and GitHub keeps one pending
        # run per group: a newer push would replace a pending release-merge cut.
        self.assertNotRegex(self.code, r"(?m)^concurrency:")
        self.assertRegex(self.code, r"(?m)^    concurrency:\n {6}group: release-pr\n")

    def test_cut_tag_has_a_per_run_concurrency_group(self) -> None:
        cut = self.code[self.code.index("  cut-tag:") :]
        self.assertRegex(cut, r"(?m)^    concurrency:\n {6}group: release-tag-\$\{\{ github\.run_id \}\}\n")

    def test_cut_waits_for_ci_after_detect_and_before_the_token(self) -> None:
        cut = self.code[self.code.index("  cut-tag:") :]
        detect = cut.index("      - name: Detect a merged release pull request")
        wait = cut.index("      - name: Wait for CI on the merge commit")
        mint = cut.index("      - name: Mint the release token")
        self.assertLess(detect, wait)
        self.assertLess(wait, mint)
        self.assertIn("if: steps.released.outputs.cut == 'true'", cut[wait:mint])
        self.assertIn("wait-ci --repo", cut[wait:mint])

    def test_cut_tag_reads_checks_and_writes_nothing(self) -> None:
        cut = self.code[self.code.index("  cut-tag:") :]
        block = cut[: cut.index("    timeout-minutes")]
        self.assertIn("checks: read", block)
        self.assertNotIn("write", block)

    def test_versions_with_repo_script_and_never_tags_or_publishes(self) -> None:
        self.assertIn("run: pnpm version-packages", self.code)
        self.assertNotRegex(self.code, r"git tag|git push --tags")
        self.assertNotRegex(self.code, r"run: .*\bpublish\b")


if __name__ == "__main__":
    unittest.main()
