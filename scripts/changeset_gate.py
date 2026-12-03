#!/usr/bin/env python3
"""Fail a pull request that changes a released package without a changeset.

A released package is a workspace member under packages/ whose package.json
is not private. A change under its directory needs at least one changeset
added in the same diff (.changeset/*.md, README.md excluded). An empty
changeset (`pnpm changeset --empty`) is the explicit no-release marker.

Usage: changeset_gate.py [--base REF]   (REF defaults to origin/main)
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path


def released_package_dirs(root: Path) -> dict[str, str]:
    """Map each released package's directory (packages/x) to its name."""
    released: dict[str, str] = {}
    for manifest in sorted((root / "packages").glob("*/package.json")):
        data = json.loads(manifest.read_text(encoding="utf-8"))
        if data.get("private") is True:
            continue
        released[manifest.parent.relative_to(root).as_posix()] = data["name"]
    return released


def changed_released_packages(
    changed_files: list[str], released: dict[str, str]
) -> dict[str, str]:
    """Return the released packages that a changed file falls under."""
    touched: dict[str, str] = {}
    for path in changed_files:
        for directory, name in released.items():
            if path.startswith(directory + "/"):
                touched[directory] = name
    return touched


def is_changeset(path: str) -> bool:
    return (
        path.startswith(".changeset/")
        and path.endswith(".md")
        and Path(path).name != "README.md"
    )


def missing_changeset_message(
    changed_files: list[str], added_files: list[str], released: dict[str, str]
) -> str | None:
    """Return the failure message, or None when the diff is acceptable."""
    touched = changed_released_packages(changed_files, released)
    if not touched:
        return None
    if any(is_changeset(path) for path in added_files):
        return None
    names = ", ".join(sorted(touched.values()))
    return (
        f"Changed released package(s) {names} with no changeset added. "
        "Run `pnpm changeset` (or `pnpm changeset --empty` for no release) "
        "and commit the .changeset/*.md file in this PR."
    )


def _git_lines(args: list[str], root: Path) -> list[str]:
    out = subprocess.run(
        ["git", *args], cwd=root, check=True, capture_output=True, text=True
    ).stdout
    return [line for line in out.splitlines() if line]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--base", default="origin/main")
    args = parser.parse_args(argv)
    root = Path(__file__).resolve().parent.parent
    diff = f"{args.base}...HEAD"
    changed = _git_lines(["diff", "--name-only", diff], root)
    added = _git_lines(["diff", "--name-only", "--diff-filter=A", diff], root)
    message = missing_changeset_message(changed, added, released_package_dirs(root))
    if message is None:
        print("changeset gate: ok")
        return 0
    print(f"::error::{message}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
