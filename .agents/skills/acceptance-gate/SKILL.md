---
name: acceptance-gate
description: Preserve the original request and verify evidence before marking a substantial system, project, code, or deliverable task complete. Use at task start and completion; skip ordinary questions and small conversational replies.
---

# Acceptance Gate

Use this shared procedure for work that creates or changes a deliverable, code,
system rule, project artifact, or external state. Keep the check proportional to
the task. A short answer does not need a packet.

1. At the start, copy Woray's actual request into a baseline file without
   replacing it with an agent summary. Add the allowed scope and a small set of
   observable criteria. If a criterion is ambiguous, state the assumption or
   resolve it before dependent work.
2. Run `python scripts/acceptance_gate.py prepare BASELINE.json RESULT.json`
   before doing the substantial work. The result template records a digest of
   the baseline and starts with every criterion unverified.
3. Do the authorized work. Keep tests and the original criteria intact. If
   Woray changes the request, preserve the old baseline and prepare a new
   version with a reference to that change. Do not silently edit the baseline
   or use a weaker test to justify completion.
4. At the end, fill each criterion with `pass`, `fail`, or `unverified` and name
   the observed evidence. Run `python scripts/acceptance_gate.py check
   BASELINE.json RESULT.json`. Report the result and anything unverified.
   Claim complete only when the checker returns `COMPLETE` and the evidence has
   been reviewed for truth and usefulness.

If the checker is unavailable in the current host, perform the comparison
manually and report that the machine gate was not run. Do not describe the
packet as validated.

The script checks packet consistency, missing evidence, changed baselines, and
unsupported completion claims. It cannot tell whether the request was copied
faithfully, whether evidence is true, or whether Woray likes the result. The
agent remains accountable for that review. A host-specific hook may later run
the checker at task completion, but no hook or cross-host enforcement is
implied by this skill.

Baseline and result JSON use the fields generated or validated by the script.
Minimal baseline shape:

```json
{
  "schema_version": 1,
  "original_request": "Exact user wording relevant to this task",
  "request_ref": "chat or source reference",
  "authorized_scope": "What may be changed or delivered",
  "criteria": [{"id": "c1", "description": "Observable outcome"}]
}
```

Run `python scripts/acceptance_gate.py --help` for commands. Store packets in
the owning project or report folder, not the ForAI root.
