---
name: rtf-loop
description: Run a bounded review, test, and fix cycle on an authorized code or document target, with separate Spec and Standards findings and a verification log. Optionally use test-first implementation for a specified feature or regression. Use for requested iterative repair, not review alone.
metadata:
  version: 0.4.0
---

# RTF Loop

Repair existing work by default. Use optional test-first implementation for an
authorized feature or regression with an observable contract. A plan, review
request, or test failure does not authorize unrelated changes.

## Invocation

`/rtf-loop [target] [--iter N] [--test "cmd"] [--platform PLATFORM] [--tdd] [--diagnose]`

- Target: named files or subsystem, otherwise current project. Resolve ambiguity
  before scanning a multi-project workspace.
- Iterations: default 3; a maximum number of review/repair cycles, not a target.
- Tests: supplied command or documented project check. If none is known, ask or
  report no test signal. Do not invent a passing check.
- Platform: explicit value or known current host. Ask only if unknown and relevant.
  Do not guess available models or require a model switch because of complexity.
- TDD: optional. Read [test-first.md](references/test-first.md) in this mode.
- Diagnosis: for an authorized repair whose cause is unclear, intermittent, or
  resistant to a first fix, or needs live runtime inspection, read
  [diagnosing-bugs.md](references/diagnosing-bugs.md).
  Use it before speculative fixes; keep straightforward repairs in the normal loop.
  A diagnosis-only request authorizes investigation, not repair.

Read target rules, the relevant spec, and documented standards. Establish scope
using [review-scope.md](references/review-scope.md). Read
[severity-rubric.md](references/severity-rubric.md) and use
[output-template.md](references/output-template.md) for the log. Record the test
interface from the authorized request; ask only about consequential missing choices.

## Each iteration: review, test, fix, verify

1. **REVIEW:** inspect scoped files and necessary context. Keep two sections:
   - **Spec:** missing, incorrect, or unrequested behavior; cite requirements.
     If no spec exists, report unavailable, not an invented requirement or pass.
   - **Standards:** cite documented rules and file/line; label design heuristics
     separately. Do not duplicate tooling-enforced issues as subjective findings.
   Use the rubric for impact. Link a defect appearing on both axes and fix once.
   Independent reviewers are optional when available and authorized; otherwise
   inspect both axes directly and disclose the method.
2. **TEST:** run the agreed command in the host shell. Record exit code, counts
   when available, and tested file state. Distinguish behavioral failures from
   runner, permission, or environment failures. Follow host escalation rules;
   runner failure is neither a reproduced regression nor a TDD red result.
3. **FIX:** repair evidenced CRITICAL defects and test failures attributable to
   code within scope. Defer WARN/INFO unless their repair was requested. Record
   location, before/after behavior, and reason. In test-first mode, add one
   behavior test, observe its intended failure, then implement minimally.
   Never weaken assertions merely to obtain green.
4. **VERIFY:** after any edit, rerun relevant checks, including in the final
   allowed iteration. Review changed lines against Spec and Standards. Run the
   agreed full scoped suite before declaring clean. Earlier results do not verify
   later edits. At the iteration limit, report unresolved failures and stop.
5. **EXIT:** stop early when no known CRITICAL or behavioral failure remains and
   the final state is verified. Keep deferred findings visible. If checks cannot
   run, report BLOCKED/UNVERIFIED even when review finds no critical defect.
   Without edits, the current TEST result is sufficient; do not repeat needlessly.

Interface migrations, unrelated refactors, or expansion beyond the agreed feature
need a concrete proposal. Pause only dependent work for unresolved user decisions.

## Log and communication

Retain `<cwd>/.claude/rtf-YYYYMMDD-HHMM.md` as the default log path unless the user
specifies another. This folder name does not restrict the host. Create the log at
the start and append phase evidence as it occurs. Do not delete earlier evidence.
End with final state and separate Spec/Standards findings. Follow host speaker
labels and give concise updates; never imply workers ran when they did not.

## Optional error-pattern lookup

Use exposed CLIO error context or applicable workspace lessons when relevant.
Legacy discovery order: `CLIO_ERRORS_PATH`, user-level `.claude/CLAUDE.md`, project
`CLAUDE.md`. Read relevant lessons without exposing secrets. Tag validated fixes
matching known patterns. Propose new shared lessons; do not write memory silently.

## Origin

Optional behavioral TDD and two-axis review are informed by Matt Pocock's `tdd`
and `code-review`: https://github.com/mattpocock/skills
This ForAI adaptation does not require their tracker setup, commit work, install
packages, or spawn agents automatically.
