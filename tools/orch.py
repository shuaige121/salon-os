#!/usr/bin/env python3
"""
Contract Orchestrator v0 — tools/orch.py
Drives: load yaml → check deps → fire primary → poll outputs → acceptance → reviewer → mark done
Python 3.11+, stdlib only (+ PyYAML)
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    import yaml
except ImportError:
    sys.exit("PyYAML not found. Run: pip install pyyaml")

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
REPO_ROOT = Path(__file__).resolve().parent.parent
CONTRACTS_DIR = REPO_ROOT / "contracts"
DONE_DIR = CONTRACTS_DIR / ".done"
FAILED_DIR = CONTRACTS_DIR / ".failed"
LOGS_DIR = CONTRACTS_DIR / ".logs"

POLL_INTERVAL_SECS = 30    # seconds between output-file polls
POLL_MAX_SECS = 3600       # 1 hour max wait per primary invocation
WATCH_INTERVAL_SECS = 300  # 5 minutes between --watch cycles


# ---------------------------------------------------------------------------
# ANSI helpers
# ---------------------------------------------------------------------------
def _c(code: str, text: str) -> str:
    return f"\033[{code}m{text}\033[0m" if sys.stdout.isatty() else text

def ok(msg: str)   -> None: print(_c("32", f"[OK]   {msg}"))
def fail(msg: str) -> None: print(_c("31", f"[FAIL] {msg}"))
def info(msg: str) -> None: print(_c("36", f"[INFO] {msg}"))
def warn(msg: str) -> None: print(_c("33", f"[WARN] {msg}"))


# ---------------------------------------------------------------------------
# YAML loading
# ---------------------------------------------------------------------------
def load_contract(path: Path) -> dict[str, Any]:
    with path.open() as f:
        return yaml.safe_load(f)


def all_contract_files() -> list[Path]:
    return sorted(
        p for p in CONTRACTS_DIR.glob("*.yaml")
        if not p.name.startswith("_")
    )


# ---------------------------------------------------------------------------
# Dependency check
# ---------------------------------------------------------------------------
def deps_satisfied(contract: dict) -> tuple[bool, list[str]]:
    deps: list[str] = contract.get("dependencies") or []
    missing = [d for d in deps if not (DONE_DIR / f"{d}.json").exists()]
    return (len(missing) == 0), missing


# ---------------------------------------------------------------------------
# Done / failed markers
# ---------------------------------------------------------------------------
def mark_done(cid: str, payload: dict) -> None:
    DONE_DIR.mkdir(parents=True, exist_ok=True)
    (DONE_DIR / f"{cid}.json").write_text(
        json.dumps({"id": cid, "ts": _now(), **payload}, indent=2)
    )


def mark_failed(cid: str, payload: dict) -> None:
    FAILED_DIR.mkdir(parents=True, exist_ok=True)
    (FAILED_DIR / f"{cid}.json").write_text(
        json.dumps({"id": cid, "ts": _now(), **payload}, indent=2)
    )


def is_done(cid: str) -> bool:
    return (DONE_DIR / f"{cid}.json").exists()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
class ContractLogger:
    def __init__(self, cid: str):
        LOGS_DIR.mkdir(parents=True, exist_ok=True)
        ts = datetime.now().strftime("%Y%m%d-%H%M%S")
        self.path = LOGS_DIR / f"{cid}-{ts}.log"
        self._f = self.path.open("w")

    def write(self, line: str) -> None:
        ts = datetime.now().strftime("%H:%M:%S")
        full = f"[{ts}] {line}"
        print(full)
        self._f.write(full + "\n")
        self._f.flush()

    def close(self) -> None:
        self._f.close()


# ---------------------------------------------------------------------------
# Primary execution: build prompt and fire claude/codex subprocess
# ---------------------------------------------------------------------------
def build_primary_prompt(contract: dict) -> str:
    spec_yaml = yaml.dump(contract, allow_unicode=True, default_flow_style=False)
    lines = [
        f"You are executing contract {contract['id']}: {contract['title']}.",
        "",
        "## Contract Spec",
        "```yaml",
        spec_yaml,
        "```",
        "",
        "## Your Task",
        "Implement all items listed under `output:` according to the contract spec.",
        "Ensure each `acceptance` command will pass when run after your implementation.",
        "Be thorough, handle edge cases, and write idempotent scripts where applicable.",
    ]
    skill = (contract.get("delegate") or {}).get("primary_skill")
    if skill:
        lines.append(f"\nApply the '{skill}' skill/approach throughout your work.")
    return "\n".join(lines)


def build_reviewer_prompt(contract: dict, acceptance_results: list[dict]) -> str:
    spec_yaml = yaml.dump(contract, allow_unicode=True, default_flow_style=False)
    results_json = json.dumps(acceptance_results, indent=2)
    reviewer_prompt = (contract.get("delegate") or {}).get("reviewer_prompt", "")
    lines = [
        f"You are reviewing contract {contract['id']}: {contract['title']}.",
        "",
        "## Contract Spec",
        "```yaml",
        spec_yaml,
        "```",
        "",
        "## Acceptance Results",
        "```json",
        results_json,
        "```",
        "",
        "## Reviewer Instructions",
        reviewer_prompt,
        "",
        "## Your Task",
        "Review the implementation against the contract spec and acceptance results.",
        "Reply with one of:",
        "  APPROVED — implementation meets all requirements",
        "  REJECTED: <concise reason> — implementation has issues that must be fixed",
        "",
        "Be specific if rejecting. Focus on correctness, not style.",
    ]
    return "\n".join(lines)


def fire_agent(agent: str, prompt: str, log: ContractLogger, dry_run: bool) -> bool:
    """
    Fire claude --print or codex exec with the given prompt.
    Returns True if the subprocess exited 0.
    """
    if agent == "claude":
        cmd = ["claude", "--print", prompt]
    elif agent == "codex":
        cmd = ["codex", "exec", prompt]
    else:
        log.write(f"ERROR: unknown agent '{agent}'")
        return False

    log.write(f"Firing {agent}: {cmd[0]} {cmd[1][:60]}...")

    if dry_run:
        log.write(f"[DRY-RUN] would run: {' '.join(cmd[:2])} <prompt>")
        return True

    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=POLL_MAX_SECS,
        )
        log.write(f"{agent} exit={result.returncode}")
        if result.stdout:
            log.write(f"stdout: {result.stdout[:2000]}")
        if result.stderr:
            log.write(f"stderr: {result.stderr[:1000]}")
        return result.returncode == 0
    except subprocess.TimeoutExpired:
        log.write(f"ERROR: {agent} timed out after {POLL_MAX_SECS}s")
        return False
    except FileNotFoundError:
        log.write(f"ERROR: '{agent}' CLI not found in PATH")
        return False


# ---------------------------------------------------------------------------
# Output polling
# ---------------------------------------------------------------------------
def poll_outputs(contract: dict, log: ContractLogger, dry_run: bool) -> bool:
    """
    Poll until all output *file* paths exist (skip non-path outputs like state descriptions).
    Returns True when all file outputs are present (or dry_run).
    """
    outputs: list[str] = contract.get("output") or []
    file_outputs = [o for o in outputs if o.startswith("/") or "/" in o and not o.startswith('"')]

    if dry_run:
        log.write(f"[DRY-RUN] would poll for outputs: {file_outputs}")
        return True

    deadline = time.monotonic() + POLL_MAX_SECS
    while time.monotonic() < deadline:
        missing = []
        for rel in file_outputs:
            # strip leading whitespace / quotes
            rel = rel.strip().strip('"')
            # skip lines that are clearly state descriptions (contain spaces after path)
            if " " in rel.split("/")[-1]:
                continue
            p = REPO_ROOT / rel
            if not p.exists():
                missing.append(str(p))
        if not missing:
            log.write("All file outputs present.")
            return True
        log.write(f"Waiting for outputs: {missing}")
        time.sleep(POLL_INTERVAL_SECS)

    log.write("ERROR: timeout waiting for output files.")
    return False


# ---------------------------------------------------------------------------
# Acceptance checks
# ---------------------------------------------------------------------------
def run_acceptance(contract: dict, log: ContractLogger, dry_run: bool) -> tuple[bool, list[dict]]:
    """
    Run each acceptance command.  Returns (all_passed, results_list).
    Supports:
      - expect: regex match against stdout
      - expect_min: integer lower bound parsed from stdout
      - skip_if_missing: file path; skip this check if path absent
    """
    checks: list[dict] = contract.get("acceptance") or []
    results: list[dict] = []
    all_passed = True

    for check in checks:
        cmd_str: str = check.get("cmd", "").strip()
        expect: str | None = check.get("expect")
        expect_min: int | None = check.get("expect_min")
        skip_path: str | None = check.get("skip_if_missing")

        # Resolve skip_if_missing relative to home dir
        if skip_path:
            resolved = Path(skip_path.replace("~", str(Path.home())))
            if not resolved.exists():
                log.write(f"SKIP acceptance (missing {skip_path}): {cmd_str[:80]}")
                results.append({"cmd": cmd_str, "status": "skipped", "reason": f"missing {skip_path}"})
                continue

        if dry_run:
            log.write(f"[DRY-RUN] would run acceptance: {cmd_str[:100]}")
            results.append({"cmd": cmd_str, "status": "dry-run"})
            continue

        log.write(f"acceptance: {cmd_str[:100]}")
        try:
            result = subprocess.run(
                cmd_str,
                shell=True,
                capture_output=True,
                text=True,
                timeout=120,
                cwd=str(REPO_ROOT),
            )
            stdout = result.stdout.strip()
            stderr = result.stderr.strip()
            log.write(f"  exit={result.returncode} stdout={stdout[:200]}")

            passed = True
            reason = ""

            if result.returncode != 0:
                passed = False
                reason = f"exit {result.returncode}: {stderr[:200]}"
            elif expect is not None:
                if not re.search(expect, stdout, re.MULTILINE):
                    passed = False
                    reason = f"expect regex '{expect}' not found in: {stdout[:200]}"
            elif expect_min is not None:
                # extract first integer from stdout
                nums = re.findall(r"\d+", stdout)
                if not nums:
                    passed = False
                    reason = f"no integer found in stdout: {stdout[:200]}"
                else:
                    val = int(nums[0])
                    if val < expect_min:
                        passed = False
                        reason = f"got {val} < expect_min {expect_min}"
                    else:
                        log.write(f"  expect_min {expect_min} satisfied (got {val})")

            if passed:
                log.write(f"  PASSED")
                results.append({"cmd": cmd_str, "status": "passed", "stdout": stdout[:500]})
            else:
                log.write(f"  FAILED: {reason}")
                results.append({"cmd": cmd_str, "status": "failed", "reason": reason})
                all_passed = False

        except subprocess.TimeoutExpired:
            log.write(f"  TIMEOUT")
            results.append({"cmd": cmd_str, "status": "timeout"})
            all_passed = False

    return all_passed, results


# ---------------------------------------------------------------------------
# Reviewer check
# ---------------------------------------------------------------------------
def run_reviewer(contract: dict, acceptance_results: list[dict], log: ContractLogger, dry_run: bool) -> bool:
    """
    Fire reviewer agent with spec + acceptance results.
    Returns True if reviewer responds with APPROVED (or dry_run).
    """
    reviewer = (contract.get("delegate") or {}).get("reviewer", "claude")
    prompt = build_reviewer_prompt(contract, acceptance_results)

    log.write(f"Firing reviewer: {reviewer}")

    if dry_run:
        log.write(f"[DRY-RUN] would fire reviewer {reviewer} with review prompt")
        return True

    if reviewer == "claude":
        cmd = ["claude", "--print", prompt]
    elif reviewer == "codex":
        cmd = ["codex", "exec", prompt]
    else:
        log.write(f"ERROR: unknown reviewer '{reviewer}'")
        return False

    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=POLL_MAX_SECS,
        )
        output = result.stdout.strip()
        log.write(f"reviewer output: {output[:500]}")

        if result.returncode != 0:
            log.write(f"reviewer subprocess failed (exit {result.returncode})")
            return False

        # Accept if output contains APPROVED (case-insensitive, anywhere)
        if re.search(r"\bAPPROVED\b", output, re.IGNORECASE):
            log.write("Reviewer: APPROVED")
            return True
        else:
            log.write("Reviewer: REJECTED or inconclusive")
            return False

    except (subprocess.TimeoutExpired, FileNotFoundError) as e:
        log.write(f"ERROR running reviewer: {e}")
        return False


# ---------------------------------------------------------------------------
# Single contract run
# ---------------------------------------------------------------------------
def run_contract(contract: dict, dry_run: bool = False) -> bool:
    cid = contract["id"]
    log = ContractLogger(cid)

    try:
        log.write(f"=== Contract {cid}: {contract.get('title')} ===")
        log.write(f"type={contract.get('type')} domain={contract.get('domain')}")

        # Check deps
        satisfied, missing = deps_satisfied(contract)
        if not satisfied:
            log.write(f"BLOCKED: unmet deps {missing}")
            return False

        primary = (contract.get("delegate") or {}).get("primary", "codex")
        max_retries: int = contract.get("retry", 3)

        for attempt in range(1, max_retries + 1):
            log.write(f"--- Attempt {attempt}/{max_retries} ---")

            # Fire primary
            prompt = build_primary_prompt(contract)
            fired = fire_agent(primary, prompt, log, dry_run)
            if not fired:
                log.write(f"Primary agent failed on attempt {attempt}")
                continue

            # Poll outputs
            outputs_ready = poll_outputs(contract, log, dry_run)
            if not outputs_ready:
                log.write(f"Output poll timeout on attempt {attempt}")
                continue

            # Acceptance
            acc_passed, acc_results = run_acceptance(contract, log, dry_run)
            if not acc_passed:
                log.write(f"Acceptance failed on attempt {attempt}")
                if attempt < max_retries:
                    log.write("Will retry...")
                continue

            # Reviewer
            rev_passed = run_reviewer(contract, acc_results, log, dry_run)
            if not rev_passed:
                log.write(f"Reviewer rejected on attempt {attempt}")
                if attempt < max_retries:
                    log.write("Will retry...")
                continue

            # All passed
            mark_done(cid, {"acceptance": acc_results, "attempts": attempt})
            ok(f"Contract {cid} DONE (attempt {attempt})")
            return True

        # All retries exhausted
        mark_failed(cid, {"reason": "max retries exhausted"})
        fail(f"Contract {cid} FAILED after {max_retries} attempts")
        print(f"WHATSAPP NOTIFY: Contract {cid} '{contract.get('title')}' failed after {max_retries} retries. Check {LOGS_DIR}")
        return False

    finally:
        log.close()


# ---------------------------------------------------------------------------
# Dry-run plan printer
# ---------------------------------------------------------------------------
def print_dry_run_plan(contracts: list[dict]) -> None:
    print("\n" + "="*60)
    print("DRY-RUN EXECUTION PLAN")
    print("="*60)
    for c in contracts:
        cid = c["id"]
        satisfied, missing = deps_satisfied(c)
        done = is_done(cid)
        status = "DONE" if done else ("READY" if satisfied else f"BLOCKED({','.join(missing)})")
        primary = (c.get("delegate") or {}).get("primary", "?")
        reviewer = (c.get("delegate") or {}).get("reviewer", "?")
        skill = (c.get("delegate") or {}).get("primary_skill") or ""
        skill_str = f" [skill:{skill}]" if skill else ""
        print(f"  {cid:<12} {status:<20} {c.get('type','?'):<10} "
              f"primary={primary}{skill_str} → reviewer={reviewer}")
        outputs = c.get("output") or []
        for o in outputs[:2]:
            print(f"             output: {o[:70]}")
        checks = c.get("acceptance") or []
        for ch in checks[:2]:
            cmd = ch.get("cmd","").strip()[:70]
            print(f"             check:  {cmd}")
        if len(checks) > 2:
            print(f"             ... +{len(checks)-2} more checks")
        print()
    print("="*60)
    print(f"Total: {len(contracts)} contract(s)")
    ready = [c for c in contracts if not is_done(c["id"]) and deps_satisfied(c)[0]]
    print(f"Ready to run: {len(ready)} | Done: {sum(1 for c in contracts if is_done(c['id']))}")
    print("="*60 + "\n")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Contract Orchestrator v0 — salon-os",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python tools/orch.py --contract C0a --dry-run
  python tools/orch.py --all --dry-run
  python tools/orch.py --contract C0a
  python tools/orch.py --all
  python tools/orch.py --watch
        """,
    )
    group = p.add_mutually_exclusive_group(required=True)
    group.add_argument("--contract", metavar="ID", help="Run a single contract by id (e.g. C0a)")
    group.add_argument("--all", action="store_true", help="Run all ready contracts (respecting deps)")
    group.add_argument("--watch", action="store_true", help="Run --all every 5 minutes continuously")
    p.add_argument("--dry-run", action="store_true", help="Print plan without executing anything")
    return p.parse_args()


def run_all(dry_run: bool) -> None:
    files = all_contract_files()
    contracts = [load_contract(f) for f in files]

    if dry_run:
        print_dry_run_plan(contracts)
        return

    ready = [c for c in contracts if not is_done(c["id"]) and deps_satisfied(c)[0]]
    if not ready:
        info("No ready contracts to run.")
        return

    info(f"Running {len(ready)} ready contract(s): {[c['id'] for c in ready]}")
    for c in ready:
        run_contract(c, dry_run=False)


def main() -> None:
    args = parse_args()

    if args.dry_run and args.watch:
        sys.exit("--watch and --dry-run cannot be combined (watch implies real execution)")

    if args.contract:
        # Single contract
        matches = [f for f in all_contract_files() if load_contract(f).get("id") == args.contract]
        if not matches:
            sys.exit(f"Contract '{args.contract}' not found in {CONTRACTS_DIR}")
        contract = load_contract(matches[0])

        if args.dry_run:
            print_dry_run_plan([contract])
        else:
            success = run_contract(contract, dry_run=False)
            sys.exit(0 if success else 1)

    elif args.all:
        run_all(dry_run=args.dry_run)

    elif args.watch:
        info(f"Watch mode: running --all every {WATCH_INTERVAL_SECS}s. Ctrl-C to stop.")
        try:
            while True:
                run_all(dry_run=False)
                info(f"Sleeping {WATCH_INTERVAL_SECS}s...")
                time.sleep(WATCH_INTERVAL_SECS)
        except KeyboardInterrupt:
            info("Watch stopped by user.")


if __name__ == "__main__":
    main()
