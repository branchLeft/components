"""Tests for release_tag.py: the tag is cut only for a release merge, with the bumped packages listed.

Run: python3 -m unittest scripts/test_release_tag.py
"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import release_tag as rt  # noqa: E402

SHA = "a" * 40
REPO = "branchLeft/components"


def release_pull(merge: str = SHA, merged: bool = True, head: str = rt.RELEASE_HEAD, head_repo: str = REPO) -> dict[str, object]:
    return {
        "head": {"ref": head, "repo": {"full_name": head_repo}},
        "base": {"ref": "main", "repo": {"full_name": REPO}},
        "merged_at": "2026-12-20T10:00:00Z" if merged else None,
        "merge_commit_sha": merge,
    }


BUMPED = [("@branchleft/components", "1.0.1"), ("@branchleft/brand-branchleft", "0.3.2")]


class NextTagTest(unittest.TestCase):
    def test_first_tag_when_none_exists(self) -> None:
        self.assertEqual(rt.next_tag([]), "v0.1.0")

    def test_next_minor_after_highest_existing(self) -> None:
        self.assertEqual(rt.next_tag(["v0.6.0", "v0.8.0", "v0.7.0", "v0.5.0"]), "v0.9.0")

    def test_ignores_non_release_tags(self) -> None:
        self.assertEqual(rt.next_tag(["v0.8.0", "v1.0.0-beta.1", "ops1/x"]), "v0.9.0")


class MessageTest(unittest.TestCase):
    def test_message_lists_one_name_at_version_line_per_package(self) -> None:
        decision = rt.Decision(cut=True, tag="v0.9.0", packages=BUMPED)
        lines = decision.message().splitlines()
        self.assertEqual(lines[0], "components v0.9.0")
        self.assertIn("@branchleft/components@1.0.1", lines)
        self.assertIn("@branchleft/brand-branchleft@0.3.2", lines)


class DecideTest(unittest.TestCase):
    def test_non_release_merge_cuts_nothing(self) -> None:
        decision = rt.decide([release_pull(merge="b" * 40)], SHA, BUMPED, [], 0)
        self.assertFalse(decision.cut)

    def test_fork_branch_with_release_name_is_not_a_release(self) -> None:
        decision = rt.decide([release_pull(head_repo="someone/fork")], SHA, BUMPED, [], 0)
        self.assertFalse(decision.cut)

    def test_release_merge_cuts_next_tag_with_packages(self) -> None:
        decision = rt.decide([release_pull()], SHA, BUMPED, ["v0.8.0"], 0)
        self.assertTrue(decision.cut)
        self.assertEqual(decision.tag, "v0.9.0")
        self.assertEqual(decision.packages, BUMPED)

    def test_pending_changeset_refuses(self) -> None:
        with self.assertRaises(rt.ReleaseError):
            rt.decide([release_pull()], SHA, BUMPED, [], 1)

    def test_release_that_bumps_nothing_refuses(self) -> None:
        with self.assertRaises(rt.ReleaseError):
            rt.decide([release_pull()], SHA, [], [], 0)


class AppTaggerTest(unittest.TestCase):
    def test_app_identity_is_accepted(self) -> None:
        tagger = {"name": rt.APP_TAGGER_NAME, "email": "1+branchleft-release[bot]@users.noreply.github.com"}
        self.assertTrue(rt.app_tagger(tagger))

    def test_other_identity_is_refused(self) -> None:
        self.assertFalse(rt.app_tagger({"name": "someone", "email": "x@example.com"}))


if __name__ == "__main__":
    unittest.main()
