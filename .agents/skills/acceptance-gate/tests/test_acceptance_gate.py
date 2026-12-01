"""Regression checks for unsupported completion claims."""

from __future__ import annotations

import importlib.util
import json
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "acceptance_gate.py"
SPEC = importlib.util.spec_from_file_location("acceptance_gate", SCRIPT)
assert SPEC and SPEC.loader
gate = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(gate)


class AcceptanceGateTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.baseline = self.root / "baseline.json"
        self.result = self.root / "result.json"
        self.write(self.baseline, {
            "schema_version": 1,
            "original_request": "Build the report in Python and cite two sources.",
            "request_ref": "chat:turn-1",
            "authorized_scope": "Create one Python report; do not switch language.",
            "criteria": [
                {"id": "language", "description": "The result uses Python."},
                {"id": "sources", "description": "Two sources are cited."},
            ],
        })
        gate.prepare(self.baseline, self.result)

    def write(self, path: Path, value: dict) -> None:
        path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def completed_result(self) -> dict:
        value = json.loads(self.result.read_text(encoding="utf-8"))
        value["completion"] = "complete"
        value["remaining_unverified"] = ""
        for row in value["criteria"]:
            row["status"] = "pass"
            row["evidence"] = [f"Observed output for {row['id']}"]
        return value

    def test_complete_requires_original_criteria_and_evidence(self) -> None:
        value = self.completed_result()
        self.write(self.result, value)
        self.assertEqual(gate.check(self.baseline, self.result), "COMPLETE")

        value["criteria"][0]["evidence"] = []
        self.write(self.result, value)
        with self.assertRaisesRegex(ValueError, "without evidence"):
            gate.check(self.baseline, self.result)

        value = self.completed_result()
        value["criteria"].pop()
        self.write(self.result, value)
        with self.assertRaisesRegex(ValueError, "every original criterion"):
            gate.check(self.baseline, self.result)

    def test_incomplete_or_changed_scope_cannot_claim_complete(self) -> None:
        value = self.completed_result()
        value["criteria"][0]["status"] = "unverified"
        self.write(self.result, value)
        with self.assertRaisesRegex(ValueError, "cannot claim complete"):
            gate.check(self.baseline, self.result)

        value = self.completed_result()
        value["scope_changes"] = ["Switched to Rust"]
        self.write(self.result, value)
        with self.assertRaisesRegex(ValueError, "scope changed"):
            gate.check(self.baseline, self.result)

    def test_baseline_change_is_detected(self) -> None:
        value = json.loads(self.baseline.read_text(encoding="utf-8"))
        value["criteria"][0]["description"] = "Any programming language is fine."
        self.write(self.baseline, value)
        with self.assertRaisesRegex(ValueError, "baseline changed"):
            gate.check(self.baseline, self.result)

    def test_initial_result_cannot_be_complete(self) -> None:
        self.assertEqual(gate.check(self.baseline, self.result), "PARTIAL")


if __name__ == "__main__":
    unittest.main()
