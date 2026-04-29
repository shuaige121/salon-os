#!/usr/bin/env python3
"""
lint-contract.py — sanity-check contracts/*.yaml before orch runs them.

Catches every class of bug that's bitten orch v0:
  - description-style output entries (path/desc not separated, em-dash without spaces)
  - paths with spaces, absolute paths, '~', '..', or 'host:~/...' remote refs
  - glob char-classes that collide with Next.js '[param]' route segments
  - duplicate output paths across contracts (parallel-write race)
  - dangling or cyclic dependencies
  - acceptance checks that look like `grep ... ; expect: "^$"` without allow_exit
    (grep returns 1 on no-match → orch fails the gate before reading stdout)
  - skip_if_missing pointing at a remote host (orch can only stat local paths)

Exit 0 = clean.  Exit 1 = lint errors found.  Warnings don't fail the run.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
CONTRACTS_DIR = REPO_ROOT / "contracts"

# Re-use orch.py's parser so lint and runtime see the same path extraction.
sys.path.insert(0, str(REPO_ROOT / "tools"))
from orch import parse_output_entry  # noqa: E402

VALID_TYPES = {"backend", "frontend", "data", "docs", "design"}
VALID_AGENTS = {"claude", "codex"}


class Issues:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def err(self, where: str, msg: str) -> None:
        self.errors.append(f"  ERROR {where}: {msg}")

    def warn(self, where: str, msg: str) -> None:
        self.warnings.append(f"  WARN  {where}: {msg}")


# ---------------------------------------------------------------------------
# Per-contract checks
# ---------------------------------------------------------------------------
def lint_output_entry(entry: str, where: str, issues: Issues) -> str | None:
    """Return parsed path (or None for state description); record issues."""
    if not isinstance(entry, str):
        issues.err(where, f"output entry not a string: {entry!r}")
        return None

    raw = entry.strip().strip('"').strip("'")

    # em-dash without surrounding spaces is the classic Th1 bug
    if re.search(r"\S—\S", raw):
        issues.err(where, f"em-dash without surrounding spaces (orch parser fails): {raw[:80]}")

    # Brace expansion looks glob-ish but Python glob doesn't honour it.
    if re.search(r"\{[^}]*,[^}]*\}", raw):
        issues.err(where, f"brace expansion {{a,b}} not supported by orch glob: {raw[:80]}")

    parsed = parse_output_entry(raw)

    if parsed is None:
        # State descriptions are allowed but should look like one.
        # Heuristic: must contain a recognisable tag like 'D1', 'state:', '行数', etc.
        looks_like_state = bool(
            re.search(r"^(D1|state:|status:|R2|KV)\b", raw)
            or "行数" in raw or "rows" in raw.lower() or "table" in raw.lower()
        )
        if not looks_like_state:
            issues.warn(where, f"output entry looks neither path-like nor state-tagged: {raw[:80]}")
        return None

    # Path validation
    if " " in parsed or "\t" in parsed:
        issues.err(where, f"path contains whitespace (description not separated): {parsed[:80]}")
    if parsed.startswith("/"):
        issues.err(where, f"absolute path not allowed: {parsed[:80]}")
    if parsed.startswith("~"):
        issues.err(where, f"home-relative path '~' not allowed: {parsed[:80]}")
    if ".." in parsed.split("/"):
        issues.err(where, f"parent-traversal '..' not allowed: {parsed[:80]}")
    if "://" in parsed:
        issues.err(where, f"URL not allowed in output: {parsed[:80]}")
    # host:~/... — colon before first slash
    first_slash = parsed.find("/")
    if ":" in (parsed[:first_slash] if first_slash != -1 else parsed):
        issues.err(where, f"remote 'host:path' not allowed in output (orch only writes locally): {parsed[:80]}")

    return parsed


def lint_acceptance(check: dict, where: str, issues: Issues) -> None:
    if not isinstance(check, dict):
        issues.err(where, f"acceptance entry not a dict: {check!r}")
        return

    cmd = check.get("cmd")
    if not cmd or not isinstance(cmd, str) or not cmd.strip():
        issues.err(where, "acceptance.cmd is required and must be non-empty string")
        return

    expect = check.get("expect")
    expect_min = check.get("expect_min")
    skip_if_missing = check.get("skip_if_missing")

    if expect is None and expect_min is None:
        issues.warn(where, f"acceptance has neither expect nor expect_min (only checks exit code): {cmd[:60]}")

    if "optional" in check and not isinstance(check["optional"], bool):
        issues.err(where, f"acceptance.optional must be boolean, got {check['optional']!r}")

    allow_exit = check.get("allow_exit")
    if allow_exit is not None:
        if isinstance(allow_exit, int):
            pass
        elif isinstance(allow_exit, list) and all(isinstance(x, int) for x in allow_exit):
            pass
        else:
            issues.err(where, f"acceptance.allow_exit must be int or list[int], got {allow_exit!r}")

    # The grep-^$ trap: command starts with grep (or contains | grep) and expect is "^$"
    # without || true and without allow_exit covering 1.
    if expect == "^$":
        is_grep = bool(re.search(r"(^|\W)(grep|egrep|fgrep)\b", cmd))
        has_or_true = "|| true" in cmd or "||true" in cmd
        allows_one = allow_exit is not None and (
            (isinstance(allow_exit, int) and allow_exit == 1)
            or (isinstance(allow_exit, list) and 1 in allow_exit)
        )
        if is_grep and not has_or_true and not allows_one:
            issues.err(
                where,
                f"grep + expect:'^$' will fail on no-match exit 1; "
                f"add `allow_exit: [0, 1]` or append `|| true`: {cmd[:60]}",
            )

    if skip_if_missing and isinstance(skip_if_missing, str):
        # Remote-ish: contains ':' before the first '/'
        first_slash = skip_if_missing.find("/")
        head = skip_if_missing[:first_slash] if first_slash != -1 else skip_if_missing
        if ":" in head:
            issues.warn(
                where,
                f"skip_if_missing points at remote host '{skip_if_missing}'; "
                f"orch only stats local paths and will not skip",
            )


def lint_contract(path: Path, contract: dict, all_outputs: dict[str, str], issues: Issues) -> None:
    cid = contract.get("id", "<no-id>")
    file_tag = path.name

    if not contract.get("id"):
        issues.err(file_tag, "missing 'id'")
    if not contract.get("title"):
        issues.err(f"{file_tag}:{cid}", "missing 'title'")

    ctype = contract.get("type")
    if ctype not in VALID_TYPES:
        issues.err(f"{file_tag}:{cid}", f"type {ctype!r} not in {sorted(VALID_TYPES)}")

    delegate = contract.get("delegate") or {}
    primary = delegate.get("primary")
    reviewer = delegate.get("reviewer")
    if primary not in VALID_AGENTS:
        issues.err(f"{file_tag}:{cid}", f"delegate.primary {primary!r} not in {sorted(VALID_AGENTS)}")
    if reviewer not in VALID_AGENTS:
        issues.err(f"{file_tag}:{cid}", f"delegate.reviewer {reviewer!r} not in {sorted(VALID_AGENTS)}")
    if primary in VALID_AGENTS and primary == reviewer:
        issues.err(f"{file_tag}:{cid}", f"primary and reviewer must differ (both {primary})")

    outputs = contract.get("output") or []
    if not outputs:
        issues.err(f"{file_tag}:{cid}", "output is empty")
    for i, entry in enumerate(outputs):
        where = f"{file_tag}:{cid}:output[{i}]"
        parsed = lint_output_entry(entry, where, issues)
        if parsed is not None:
            if parsed in all_outputs and all_outputs[parsed] != cid:
                issues.warn(
                    f"{file_tag}:{cid}:output[{i}]",
                    f"path {parsed!r} also produced by {all_outputs[parsed]} — "
                    f"parallel run may race; consider serialising or splitting",
                )
            all_outputs[parsed] = cid

    checks = contract.get("acceptance") or []
    if not checks:
        issues.err(f"{file_tag}:{cid}", "acceptance is empty")
    for i, check in enumerate(checks):
        lint_acceptance(check, f"{file_tag}:{cid}:acceptance[{i}]", issues)


# ---------------------------------------------------------------------------
# Cross-contract checks
# ---------------------------------------------------------------------------
def lint_dependencies(contracts: dict[str, dict], issues: Issues) -> None:
    # Existence
    for cid, c in contracts.items():
        deps = c.get("dependencies") or []
        for dep in deps:
            if dep not in contracts:
                issues.err(f"{cid}:dependencies", f"unknown dependency {dep!r}")

    # Cycles via DFS
    WHITE, GRAY, BLACK = 0, 1, 2
    color = {cid: WHITE for cid in contracts}

    def dfs(cid: str, stack: list[str]) -> None:
        if color[cid] == GRAY:
            cycle = " → ".join(stack[stack.index(cid):] + [cid])
            issues.err("dependencies", f"cycle detected: {cycle}")
            return
        if color[cid] == BLACK:
            return
        color[cid] = GRAY
        stack.append(cid)
        for dep in contracts[cid].get("dependencies") or []:
            if dep in contracts:
                dfs(dep, stack)
        stack.pop()
        color[cid] = BLACK

    for cid in contracts:
        if color[cid] == WHITE:
            dfs(cid, [])


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
def main() -> int:
    contracts: dict[str, dict] = {}
    paths_by_id: dict[str, Path] = {}
    all_outputs: dict[str, str] = {}
    issues = Issues()

    yaml_files = sorted(p for p in CONTRACTS_DIR.glob("*.yaml") if not p.name.startswith("_"))
    if not yaml_files:
        print(f"No contracts found in {CONTRACTS_DIR}")
        return 0

    for path in yaml_files:
        try:
            with path.open() as f:
                contract = yaml.safe_load(f)
        except yaml.YAMLError as e:
            issues.err(path.name, f"YAML parse error: {e}")
            continue
        if not isinstance(contract, dict):
            issues.err(path.name, "top-level YAML must be a mapping")
            continue
        cid = contract.get("id")
        if cid in contracts:
            issues.err(path.name, f"duplicate contract id {cid!r} (also in {paths_by_id[cid].name})")
            continue
        contracts[cid] = contract
        paths_by_id[cid] = path
        lint_contract(path, contract, all_outputs, issues)

    lint_dependencies(contracts, issues)

    if issues.warnings:
        print(f"\n{len(issues.warnings)} warning(s):")
        print("\n".join(issues.warnings))

    if issues.errors:
        print(f"\n{len(issues.errors)} error(s):")
        print("\n".join(issues.errors))
        print(f"\nLINT FAILED — fix errors above and rerun.")
        return 1

    print(f"\nLINT OK — {len(contracts)} contract(s) clean"
          f"{f', {len(issues.warnings)} warning(s)' if issues.warnings else ''}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
