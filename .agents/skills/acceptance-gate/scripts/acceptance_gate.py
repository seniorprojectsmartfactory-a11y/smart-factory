#!/usr/bin/env python3
"""Check that a completion claim still matches a recorded request baseline."""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path
from typing import Any


def load_object(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"{path}: expected a JSON object")
    return value


def nonempty(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def baseline_ids(baseline: dict[str, Any]) -> list[str]:
    if baseline.get("schema_version") != 1:
        raise ValueError("baseline: schema_version must be 1")
    for key in ("original_request", "request_ref", "authorized_scope"):
        if not nonempty(baseline.get(key)):
            raise ValueError(f"baseline: {key} is required")
    criteria = baseline.get("criteria")
    if not isinstance(criteria, list) or not criteria:
        raise ValueError("baseline: criteria must be a nonempty list")
    ids: list[str] = []
    for criterion in criteria:
        if not isinstance(criterion, dict) or not nonempty(criterion.get("id")) or not nonempty(criterion.get("description")):
            raise ValueError("baseline: each criterion needs id and description")
        ids.append(criterion["id"])
    if len(ids) != len(set(ids)):
        raise ValueError("baseline: criterion ids must be unique")
    return ids


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def prepare(baseline_path: Path, result_path: Path) -> str:
    baseline = load_object(baseline_path)
    ids = baseline_ids(baseline)
    if result_path.exists():
        raise ValueError(f"result already exists: {result_path}")
    result = {
        "schema_version": 1,
        "baseline_sha256": digest(baseline_path),
        "completion": "partial",
        "scope_changes": [],
        "criteria": [{"id": item, "status": "unverified", "evidence": []} for item in ids],
        "remaining_unverified": "Work has not been checked yet.",
    }
    result_path.parent.mkdir(parents=True, exist_ok=True)
    result_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return f"PREPARED {result_path}"


def check(baseline_path: Path, result_path: Path) -> str:
    baseline = load_object(baseline_path)
    ids = baseline_ids(baseline)
    result = load_object(result_path)
    if result.get("schema_version") != 1:
        raise ValueError("result: schema_version must be 1")
    if result.get("baseline_sha256") != digest(baseline_path):
        raise ValueError("result: baseline changed after preparation or digest is wrong")
    completion = result.get("completion")
    if completion not in ("complete", "partial", "blocked"):
        raise ValueError("result: completion must be complete, partial, or blocked")
    changes = result.get("scope_changes")
    if not isinstance(changes, list):
        raise ValueError("result: scope_changes must be a list")
    if completion == "complete" and changes:
        raise ValueError("result: scope changed; prepare a new baseline before claiming complete")
    rows = result.get("criteria")
    if not isinstance(rows, list) or len(rows) != len(ids):
        raise ValueError("result: every original criterion must appear exactly once")
    observed: list[str] = []
    all_pass = True
    for row in rows:
        if not isinstance(row, dict) or row.get("id") not in ids:
            raise ValueError("result: unknown criterion id")
        observed.append(row["id"])
        status = row.get("status")
        if status not in ("pass", "fail", "unverified"):
            raise ValueError(f"result: invalid status for {row['id']}")
        evidence = row.get("evidence")
        if not isinstance(evidence, list) or any(not nonempty(item) for item in evidence):
            raise ValueError(f"result: evidence for {row['id']} must be a list of nonempty strings")
        if status == "pass" and not evidence:
            raise ValueError(f"result: {row['id']} claims pass without evidence")
        all_pass &= status == "pass"
    if len(observed) != len(set(observed)) or set(observed) != set(ids):
        raise ValueError("result: original criterion ids were duplicated or replaced")
    if completion == "complete" and not all_pass:
        raise ValueError("result: cannot claim complete with failed or unverified criteria")
    if completion != "complete" and not nonempty(result.get("remaining_unverified")):
        raise ValueError("result: partial or blocked work needs a remaining_unverified note")
    return "COMPLETE" if completion == "complete" else completion.upper()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("prepare", "check"))
    parser.add_argument("baseline", type=Path)
    parser.add_argument("result", type=Path)
    args = parser.parse_args()
    try:
        print(prepare(args.baseline, args.result) if args.action == "prepare" else check(args.baseline, args.result))
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"BLOCKED: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
