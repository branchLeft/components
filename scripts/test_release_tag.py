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
        decision = rt.decide([release_pull()], SHA, BUMPED, [("v0.8.0", "c" * 40)], 0)
        self.assertTrue(decision.cut)
        self.assertEqual(decision.tag, "v0.9.0")
        self.assertEqual(decision.packages, BUMPED)

    def test_run_twice_on_one_commit_cuts_one_tag(self) -> None:
        tags: list[tuple[str, str]] = [("v0.8.0", "c" * 40)]
        first = rt.decide([release_pull()], SHA, BUMPED, tags, 0)
        self.assertTrue(first.cut)
        tags.append((first.tag, SHA))  # the first run's tag now exists on SHA
        second = rt.decide([release_pull()], SHA, BUMPED, tags, 0)
        self.assertFalse(second.cut)
        self.assertIn(first.tag, second.reason)
        self.assertEqual([name for name, _ in tags], ["v0.8.0", "v0.9.0"])

    def test_tag_on_another_commit_does_not_block_the_next_release(self) -> None:
        decision = rt.decide([release_pull()], SHA, BUMPED, [("v0.9.0", "d" * 40)], 0)
        self.assertEqual(decision.tag, "v0.10.0")

    def test_existing_tags_reads_annotated_tags_through_to_their_commit(self) -> None:
        from unittest import mock

        answers = {
            "repos/R/git/matching-refs/tags/v": [
                {"ref": "refs/tags/v0.9.0", "object": {"type": "tag", "sha": "t" * 40}},
                {"ref": "refs/tags/v0.8.0", "object": {"type": "commit", "sha": "c" * 40}},
            ],
            "repos/R/git/tags/" + "t" * 40: {"object": {"type": "commit", "sha": SHA}},
        }

        def fake(method: str, endpoint: str, fields: dict[str, str]) -> object:
            return answers[endpoint]

        with mock.patch.object(rt, "gh_api", side_effect=fake):
            self.assertEqual(rt.existing_tags("R"), [("v0.9.0", SHA), ("v0.8.0", "c" * 40)])

    def test_pending_changeset_refuses(self) -> None:
        with self.assertRaises(rt.ReleaseError):
            rt.decide([release_pull()], SHA, BUMPED, [], 1)

    def test_release_that_bumps_nothing_refuses(self) -> None:
        with self.assertRaises(rt.ReleaseError):
            rt.decide([release_pull()], SHA, [], [], 0)


class AppTaggerTest(unittest.TestCase):
    def test_app_identity_is_accepted(self) -> None:
        tagger = {"name": "branchleft-release[bot]", "email": "1+branchleft-release[bot]@users.noreply.github.com"}
        self.assertTrue(rt.app_tagger(tagger))

    def test_other_identity_is_refused(self) -> None:
        self.assertFalse(rt.app_tagger({"name": "someone", "email": "x@example.com"}))


class WaitForCiTest(unittest.TestCase):
    """A cut waits for CI on its commit; only a green check lets it through."""

    def test_cut_happens_only_after_pending_ci_turns_green(self) -> None:
        running = [{"id": 1, "name": rt.CI_CHECK_NAME, "status": "in_progress", "conclusion": None}]
        green = [{"id": 1, "name": rt.CI_CHECK_NAME, "status": "completed", "conclusion": "success"}]
        events: list[str] = []
        answers = iter([running, running, green])

        def fetch() -> list[dict[str, object]]:
            events.append("poll")
            return next(answers)

        def sleep(seconds: float) -> None:
            events.append(f"sleep{int(seconds)}")

        rt.wait_for_ci(SHA, fetch, sleep, interval=30, timeout=1800)
        events.append("cut")
        self.assertEqual(events, ["poll", "sleep30", "poll", "sleep30", "poll", "cut"])

    def test_red_ci_refuses_and_never_reaches_the_cut(self) -> None:
        failed = [{"id": 1, "name": rt.CI_CHECK_NAME, "status": "completed", "conclusion": "failure"}]
        with self.assertRaises(rt.CiNotGreen) as raised:
            rt.wait_for_ci(SHA, lambda: failed, lambda _s: None)
        self.assertIn("no tag is cut", str(raised.exception))
        self.assertIn("re-run", str(raised.exception))

    def test_cancelled_ci_refuses(self) -> None:
        cancelled = [{"id": 1, "name": rt.CI_CHECK_NAME, "status": "completed", "conclusion": "cancelled"}]
        with self.assertRaises(rt.CiNotGreen):
            rt.wait_for_ci(SHA, lambda: cancelled, lambda _s: None)

    def test_missing_check_polls_until_timeout_then_refuses(self) -> None:
        sleeps: list[float] = []
        with self.assertRaises(rt.CiNotGreen) as raised:
            rt.wait_for_ci(SHA, lambda: [], sleeps.append, interval=30, timeout=90)
        self.assertEqual(sleeps, [30, 30, 30])
        self.assertIn("missing", str(raised.exception))

    def test_still_running_at_timeout_refuses(self) -> None:
        running = [{"id": 1, "name": rt.CI_CHECK_NAME, "status": "queued", "conclusion": None}]
        with self.assertRaises(rt.CiNotGreen) as raised:
            rt.wait_for_ci(SHA, lambda: running, lambda _s: None, interval=30, timeout=60)
        self.assertIn("still queued", str(raised.exception))

    def test_newest_run_of_the_check_decides_as_publish_yml_does(self) -> None:
        runs = [
            {"id": 9, "name": rt.CI_CHECK_NAME, "status": "completed", "conclusion": "success"},
            {"id": 12, "name": rt.CI_CHECK_NAME, "status": "completed", "conclusion": "failure"},
            {"id": 20, "name": "Other", "status": "completed", "conclusion": "failure"},
        ]
        with self.assertRaises(rt.CiNotGreen):
            rt.wait_for_ci(SHA, lambda: runs, lambda _s: None)

    def test_ci_check_name_matches_publish_yml(self) -> None:
        publish = (Path(__file__).resolve().parents[1] / ".github" / "workflows" / "publish.yml").read_text(encoding="utf-8")
        self.assertIn(f'select(.name == "{rt.CI_CHECK_NAME}")', publish)


if __name__ == "__main__":
    unittest.main()
