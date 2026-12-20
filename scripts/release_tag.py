#!/usr/bin/env python3
"""Detect or cut the release tag for a merged release pull request.

  detect --repo ORG/REPO --sha SHA   prints cut=true and tag=vX.Y.Z, or cut=false.
  wait-ci --repo ORG/REPO --sha SHA  returns when the CI check on SHA is green; fails otherwise.
  cut --repo ORG/REPO --sha SHA      creates the annotated tag on SHA with the App token.

The packages here version independently (Changesets), so the tag is a release
train counter, not a package version: it is the next minor after the highest
existing vX.Y.Z tag. Its message is the record of intent that
scripts/release-plan.mjs reads: one `name@version` line for every workspace
package whose version this merge bumped. publish.yml refuses the tag unless
that list matches the packages due on the registry.

The tag object is unsigned (the API cannot sign); publish.yml accepts it only
through scripts/check_release_tag.py's App branch. Stops on a pending
changeset, a merge that bumps nothing, or a tag that already exists.
Tests: scripts/test_release_tag.py.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

from check_release_tag import APP_TAGGER_EMAIL_SUFFIX, APP_TAGGER_NAME

RELEASE_HEAD = "changeset-release/main"
TAG_PATTERN = re.compile(r"v(\d+)\.(\d+)\.(\d+)")
FIRST_TAG = "v0.1.0"
# The CI check publish.yml requires on the tagged commit. publish.yml's own step
# matches this name; a test holds the two equal, so they cannot drift.
CI_CHECK_NAME = "Lint, Format & Test"
WAIT_INTERVAL_SECONDS = 30
WAIT_TIMEOUT_SECONDS = 30 * 60


class ReleaseError(Exception):
    """A release that must not be cut; the message says why."""


class CiNotGreen(ReleaseError):
    """CI on the merge commit did not pass in time; nothing is cut and a re-run is safe."""


@dataclass(frozen=True)
class Decision:
    cut: bool
    tag: str = ""
    packages: list[tuple[str, str]] = field(default_factory=list)
    reason: str = ""

    def message(self) -> str:
        lines = [f"components {self.tag}", ""]
        lines += [f"{name}@{version}" for name, version in self.packages]
        return "\n".join(lines) + "\n"


def is_release_merge(pulls: list[dict[str, object]], sha: str) -> bool:
    """Whether `sha` is the merge commit of a merged release pull request into main."""
    for pull in pulls:
        head = pull.get("head")
        base = pull.get("base")
        if not isinstance(head, dict) or not isinstance(base, dict):
            continue
        head_repo = head.get("repo")
        base_repo = base.get("repo")
        if not isinstance(head_repo, dict) or not isinstance(base_repo, dict):
            continue
        # A fork's branch named like the release branch is not this repo's release.
        same_repo = head_repo.get("full_name") == base_repo.get("full_name")
        if (
            same_repo
            and head.get("ref") == RELEASE_HEAD
            and base.get("ref") == "main"
            and bool(pull.get("merged_at"))
            and pull.get("merge_commit_sha") == sha
        ):
            return True
    return False


def pending_changesets(root: Path) -> list[Path]:
    """The changeset files still pending under `root`, as the release workflow counts them."""
    return sorted(p for p in (root / ".changeset").glob("*.md") if p.name != "README.md")


def git_show_text(root: Path, args: list[str]) -> str:
    result = subprocess.run(["git", "-C", str(root), *args], check=False, capture_output=True, text=True)
    if result.returncode != 0:
        raise ReleaseError(f"git {' '.join(args)} failed: {result.stderr.strip()}")
    return result.stdout


def public_versions(root: Path, rev: str) -> dict[str, str]:
    """name -> version for every non-private packages/*/package.json at `rev`."""
    found: dict[str, str] = {}
    for path in git_show_text(root, ["ls-tree", "-r", "--name-only", rev, "packages"]).splitlines():
        parts = path.split("/")
        if len(parts) != 3 or parts[2] != "package.json":
            continue
        manifest = json.loads(git_show_text(root, ["show", f"{rev}:{path}"]))
        if manifest.get("private"):
            continue
        name, version = manifest.get("name"), manifest.get("version")
        if not isinstance(name, str) or not isinstance(version, str):
            raise ReleaseError(f"{path} has no name or version string")
        found[name] = version
    return found


def bumped_packages(root: Path, sha: str) -> list[tuple[str, str]]:
    """The (name, version) pairs this merge changed relative to its first parent, sorted."""
    before = public_versions(root, f"{sha}^1")
    after = public_versions(root, sha)
    return sorted((name, version) for name, version in after.items() if before.get(name) != version)


def next_tag(existing: list[str]) -> str:
    """The next minor after the highest vX.Y.Z in `existing`, or FIRST_TAG when there is none."""
    found = [m for m in (TAG_PATTERN.fullmatch(t) for t in existing) if m]
    if not found:
        return FIRST_TAG
    major, minor, _ = max((int(m.group(1)), int(m.group(2)), int(m.group(3))) for m in found)
    return f"v{major}.{minor + 1}.0"


def decide(
    pulls: list[dict[str, object]],
    sha: str,
    packages: list[tuple[str, str]],
    tags: list[tuple[str, str]],
    pending: int,
) -> Decision:
    """Cut nothing, or cut the next tag on sha. `tags` are (name, commit sha) pairs.

    Raises when a cut would be unsafe. A commit that already carries a release tag
    is never cut again: a re-run of the same merge does nothing and says so.
    """
    if not is_release_merge(pulls, sha):
        return Decision(cut=False, reason=f"{sha} is not the merge commit of a release pull request into main")
    on_commit = sorted(name for name, commit in tags if commit == sha)
    if on_commit:
        return Decision(cut=False, reason=f"{sha} already carries {on_commit[0]}; no tag is cut")
    if pending:
        # A changeset still pending at the merge means the manifests here are not
        # the released ones; refuse rather than tag a version nobody reviewed.
        raise ReleaseError(f"{pending} changeset(s) pending at the release merge; no tag is cut")
    if not packages:
        raise ReleaseError(f"{sha} is a release merge that bumps no package; no tag is cut")
    names = [name for name, _ in tags]
    tag = next_tag(names)
    if tag in names:
        raise ReleaseError(f"{tag} already exists; a tag is never moved or cut twice")
    return Decision(cut=True, tag=tag, packages=packages)


def latest_ci_check(runs: list[dict[str, object]]) -> dict[str, object] | None:
    """The newest run of the CI check, by id: the same pick publish.yml makes."""
    named = [run for run in runs if run.get("name") == CI_CHECK_NAME]
    if not named:
        return None
    return max(named, key=lambda run: int(str(run.get("id", 0))))


def wait_for_ci(
    sha: str,
    fetch_runs: Callable[[], list[dict[str, object]]],
    sleep: Callable[[float], None],
    interval: int = WAIT_INTERVAL_SECONDS,
    timeout: int = WAIT_TIMEOUT_SECONDS,
) -> None:
    """Return once the CI check on `sha` completed green. Raises CiNotGreen otherwise.

    A missing check is polled like a running one, until the timeout: CI starts a few
    seconds after the push, so it may not be listed yet.
    """
    waited = 0
    while True:
        check = latest_ci_check(fetch_runs())
        if check is not None and check.get("status") == "completed":
            conclusion = check.get("conclusion")
            if conclusion == "success":
                return
            raise CiNotGreen(f"CI for {sha} ended {conclusion}; no tag is cut. A re-run of this job is safe.")
        if waited >= timeout:
            state = "missing" if check is None else f"still {check.get('status')}"
            raise CiNotGreen(
                f"CI for {sha} is {state} after {timeout // 60} minutes; no tag is cut. A re-run of this job is safe."
            )
        sleep(interval)
        waited += interval


def ci_check_runs(repo: str, sha: str) -> list[dict[str, object]]:
    loaded = gh_api("GET", f"repos/{repo}/commits/{sha}/check-runs?per_page=100", {})
    if not isinstance(loaded, dict) or not isinstance(loaded.get("check_runs"), list):
        raise ReleaseError(f"check-runs for {sha} did not return a list")
    return [run for run in loaded["check_runs"] if isinstance(run, dict)]


def app_tagger(tagger: object) -> bool:
    """Whether a tag object's tagger is the release App's identity, as check_release_tag.py judges it."""
    if not isinstance(tagger, dict):
        return False
    return tagger.get("name") == APP_TAGGER_NAME and str(tagger.get("email", "")).endswith(APP_TAGGER_EMAIL_SUFFIX)


def gh_api(method: str, endpoint: str, fields: dict[str, str]) -> object:
    """Call the REST API through gh with string fields. Returns the parsed JSON body."""
    command = ["gh", "api", "--method", method, endpoint]
    for key, value in fields.items():
        command += ["-f", f"{key}={value}"]
    result = subprocess.run(command, check=False, capture_output=True, text=True)
    if result.returncode != 0:
        raise ReleaseError(f"gh api {method} {endpoint} failed: {result.stderr.strip()}")
    return json.loads(result.stdout)


def existing_tags(repo: str) -> list[tuple[str, str]]:
    """Every vX.Y.Z-style tag as (name, commit sha). An annotated tag is read through to its commit."""
    loaded = gh_api("GET", f"repos/{repo}/git/matching-refs/tags/v", {})
    if not isinstance(loaded, list):
        raise ReleaseError("matching-refs did not return a list")
    found: list[tuple[str, str]] = []
    for ref in loaded:
        if not isinstance(ref, dict) or not isinstance(ref.get("ref"), str):
            raise ReleaseError("matching-refs entry without a ref")
        name = str(ref["ref"]).removeprefix("refs/tags/")
        target = ref.get("object")
        if not isinstance(target, dict) or not isinstance(target.get("sha"), str):
            raise ReleaseError(f"{name} has no object sha")
        commit = str(target["sha"])
        if target.get("type") == "tag":
            tag_object = gh_api("GET", f"repos/{repo}/git/tags/{commit}", {})
            inner = tag_object.get("object") if isinstance(tag_object, dict) else None
            if not isinstance(inner, dict) or not isinstance(inner.get("sha"), str):
                raise ReleaseError(f"{name}: annotated tag does not name a commit")
            commit = str(inner["sha"])
        found.append((name, commit))
    return found


def pulls_for(repo: str, sha: str) -> list[dict[str, object]]:
    loaded = gh_api("GET", f"repos/{repo}/commits/{sha}/pulls", {})
    if not isinstance(loaded, list):
        raise ReleaseError("commits/pulls did not return a list")
    return [pull for pull in loaded if isinstance(pull, dict)]


def checkout_head(root: Path) -> str:
    return git_show_text(root, ["rev-parse", "HEAD"]).strip()


def plan(repo: str, sha: str, root: Path) -> Decision:
    """Read the merge, the manifests and the tags, then decide. Writes nothing."""
    pulls = pulls_for(repo, sha)
    if not is_release_merge(pulls, sha):
        return Decision(cut=False, reason=f"{sha} is not the merge commit of a release pull request into main")
    return decide(pulls, sha, bumped_packages(root, sha), existing_tags(repo), len(pending_changesets(root)))


def cut(repo: str, sha: str, root: Path) -> Decision:
    if checkout_head(root) != sha:
        raise ReleaseError(f"checkout HEAD is not {sha}; the manifests read would not be the tagged commit")
    decision = plan(repo, sha, root)
    if not decision.cut:
        raise ReleaseError(decision.reason)
    tag_object = gh_api(
        "POST",
        f"repos/{repo}/git/tags",
        {"tag": decision.tag, "message": decision.message(), "object": sha, "type": "commit"},
    )
    if not isinstance(tag_object, dict) or not isinstance(tag_object.get("sha"), str):
        raise ReleaseError("the tag object came back without a sha")
    # Read back what GitHub stamped, and stop before the ref exists: an unreferenced
    # tag object is harmless, but a ref with the wrong tagger burns the version,
    # because check_release_tag.py refuses it and the ruleset forbids moving it.
    stamped = gh_api("GET", f"repos/{repo}/git/tags/{tag_object['sha']}", {})
    if not isinstance(stamped, dict) or not app_tagger(stamped.get("tagger")):
        raise ReleaseError(
            f"the tag object's tagger is not {APP_TAGGER_NAME}; no ref was created, so {decision.tag} is still free"
        )
    gh_api("POST", f"repos/{repo}/git/refs", {"ref": f"refs/tags/{decision.tag}", "sha": str(tag_object["sha"])})
    return decision


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Detect or cut the release tag for a merged release pull request.")
    parser.add_argument("command", choices=("detect", "wait-ci", "cut"))
    parser.add_argument("--repo", required=True)
    parser.add_argument("--sha", required=True)
    parser.add_argument("--root", default=".", type=Path)
    args = parser.parse_args(argv)
    try:
        if args.command == "detect":
            decision = plan(args.repo, args.sha, args.root)
            if decision.reason:
                print(f"::notice::{decision.reason}", file=sys.stderr)
            print(f"cut={'true' if decision.cut else 'false'}")
            if decision.cut:
                print(f"tag={decision.tag}")
            return 0
        if args.command == "wait-ci":
            wait_for_ci(args.sha, lambda: ci_check_runs(args.repo, args.sha), time.sleep)
            print(f"CI check {CI_CHECK_NAME!r} is green on {args.sha}")
            return 0
        decision = cut(args.repo, args.sha, args.root)
        print(f"cut {decision.tag} on {args.sha}")
        return 0
    except ReleaseError as error:  # CiNotGreen is a ReleaseError
        print(f"::error::{error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
