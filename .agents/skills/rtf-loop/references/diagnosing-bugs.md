# Optional diagnosis for hard bugs

Use when the cause is unclear, a symptom is intermittent, a performance regression
needs explanation, or an attempted fix failed. The purpose is a supported cause
and a verifiable repair, not a fixed number of hypotheses or extra ceremony.

## Establish evidence

1. Record expected versus observed behavior, exact trigger, environment/version,
   relevant recent changes, and scope. Read code and existing logs as needed to
   design a probe; distinguish a hypothesis from an established cause.
2. Build the smallest practical runnable signal for the reported symptom: test,
   CLI fixture, request replay, browser action, or timing harness. Run it before
   claiming reproduction. Runner failure is not the user's bug. Redact secrets
   from commands and saved artifacts; do not capture more data than needed.
3. Minimize inputs one change at a time while preserving the symptom. For flaky
   bugs record failures/attempts and conditions; do not promise determinism or
   force an arbitrary reproduction percentage. For performance, retain comparable
   baseline/input/environment and a stated threshold or observed distribution.

## Test causes

- List plausible competing explanations, each with a prediction and a probe that
  can distinguish it. Use as many as the evidence warrants, not a quota.
- Before a potentially long investigation, state a bounded probe/time budget and
  what evidence would change the next action. Default to at most three distinct
  targeted probes before reassessing; do not hide endless probing inside an RTF
  iteration. An explicitly supplied budget takes precedence.
- Change one factor per probe where practical. Use a debugger, targeted logs, or
  a profiler for the relevant question. Record result and whether it supports,
  weakens, or leaves the hypothesis unresolved. Avoid treating correlation as proof.

- Work within existing authority. Production instrumentation, new external access,
  destructive state changes, and unrelated refactors need their own authorization.
- If reproduction is unavailable or the budget ends without discriminating
  evidence, summarize attempts, strongest remaining hypotheses, and the smallest
  missing input. Continue useful read-only analysis if possible, but do not apply
  a speculative repair or declare success. Mark the result inconclusive/unverified.

### Optional live debugger route: DebugMCP

When a reproducible runtime bug depends on execution flow, a breakpoint, or a
specific variable value, check whether a working DebugMCP MCP connection is
already available to the current agent. If it is, read its `debug-live` skill
and use a targeted debugger probe within the investigation budget above. Request
only the variable values needed for the hypothesis and avoid exposing secrets.

If DebugMCP is unavailable, surface it as an optional setup suggestion for this
specific bug. Explain that setup may install a VS Code extension or standalone
CLI, register an MCP server with the agent, and install the companion skill.
Ask before changing those runtime or user-level settings unless the user has
already authorized that setup. Once authorized, set up the route that fits the
current host and verify the MCP connection before using it. Do not claim it is
ready until the MCP connection and a bounded debug probe have been verified.
Continue with another suitable
probe if setup is declined or impractical. DebugMCP is a diagnosis aid; return
to RTF's repair and verification steps afterward.

Source: https://github.com/microsoft/DebugMCP

## Repair and close

When repair is authorized and evidence supports a cause, capture a regression at
the public interface that exercises the real failure path, observe its failure,
then fix minimally. If no suitable test interface exists, disclose the gap and
use the original reproducer as evidence; do not silently refactor the architecture.

Re-run both the original scenario and relevant regression suite on the final
state. For intermittent behavior report before/after counts and residual
uncertainty, not proof from one passing run. Remove only instrumentation you
introduced, preserving user changes and useful evidence. Return to RTF's final
verification and severity rules. Record cause, fix, evidence, and limits; propose
durable lessons separately rather than editing shared memory automatically.

Suggested log detail, only for this mode:

```text
Symptom / expected behavior:
Reproducer and original result:
Probe budget:
Hypothesis | distinguishing probe | result | interpretation
Supported cause or unresolved hypotheses:
Fix authority / scope:
Original-scenario recheck:
Regression verification:
Instrumentation cleanup / limitations:
```
