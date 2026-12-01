# RTF log

Fill only evidence-backed fields. Append evidence as phases run; put final state
at the end. Never hide failed final verification behind an earlier green result.

```markdown
# RTF run: timestamp
Target:
Platform:
Mode: repair / test-first / diagnosis (state whether repair is authorized)
Iteration limit:
Review scope: committed / working-tree / explicit files
Baseline: exact commit / not applicable
Spec source:
Standards source:
Test command:
Reviewer method: direct / independent

## Diagnosis (when used)
Symptom / expected behavior:
Reproducer / original result:
Probe budget:
Hypotheses, probes, results and interpretation:
Supported cause / remaining uncertainty:

## Iteration 1
### Spec
Findings: severity, cited requirement, location, evidence; or unavailable
### Standards
Rule violations and separately labeled heuristics; or no findings
### Test
Command, exit code, counts, tested state; or blocker
### Fix
Location, before/after behavior, reason; or no edits
### Verification
Post-edit results and changed-line review; or unchanged, previous test valid
### Deferred
WARN/INFO and unresolved issues

## Final state
Status: Clean / Warnings Remaining / Unresolved / BLOCKED-UNVERIFIED
Iterations used:
Final verification:
Remaining Spec findings:
Remaining Standards findings:
Known error patterns:
Original-scenario recheck / instrumentation cleanup (diagnosis mode):
Limitations / next action:
```

Clean requires final checks and no findings. Warnings Remaining requires verified
behavior but retains noncritical findings. Unresolved means defects or behavioral
failures remain. BLOCKED-UNVERIFIED means verification could not establish the
final result. Lead the user summary with unresolved criticals or blocked checks.
