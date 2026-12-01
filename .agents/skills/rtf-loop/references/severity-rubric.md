# Severity rubric

Impact is independent of the Spec or Standards axis.

| Level | Evidence | Default action |
|---|---|---|
| CRITICAL | Demonstrated wrong required behavior, attributable test failure, unsafe memory/concurrency behavior, data loss, or a rule breach with concrete correctness/security impact | Fix within scope and verify |
| WARN | Maintenance/design risk or non-blocking rule breach without demonstrated incorrect behavior | Report; fix only if requested |
| INFO | Optional clarity or documentation improvement | Report briefly if useful |

Give axis, severity, file/line, requirement or rule, observed evidence, consequence.
Label hypotheses and design heuristics. A smell is not a hard violation unless a
project rule establishes one; project rules override general design preferences.
Classify behavior, not keywords: missing volatile with proved ISR impact can be
CRITICAL, while an unsupported guess is not a confirmed defect. Missing test
infrastructure is BLOCKED, not automatically a production bug. Missing spec is
unavailable evidence, not a passing Spec review.
