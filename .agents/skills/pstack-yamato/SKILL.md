---
name: pstack-yamato
description: Guide Yamato through evidence-based investigation, bug fixes, and verification on nontrivial Coding tasks. Use for a real defect or uncertain behavior that needs a traced cause; use RTF Loop when the request specifically calls for bounded review-test-fix cycles.
---

# Pstack for Yamato

Use this ForAI adaptation of pstack's engineering approach inside Yamato's
existing Code Task Packet and mode workflow. Select Debug Mode for a defect,
Build Mode for an authorized change, or a read-only investigation when no edit
was requested. Read the target repository's local instructions first.

## Investigation and repair

1. State the observed behavior, expected behavior, affected surface, and the
   smallest reproducible case. Run it when the available tools and permissions
   permit. If it cannot be reproduced, say what was tried and what evidence is
   still missing.
2. Trace the relevant call path and data shape. Form a small set of competing
   cause hypotheses. Test the one that most narrows the possibilities with
   logs, a focused test, or direct inspection. Separate observations from
   inference; discard a hypothesis when evidence refutes it.
3. Before editing, name the supported failure mechanism and the narrowest
   change that addresses it. If the mechanism remains uncertain, keep
   investigating or report the limit instead of shipping a speculative guard.
4. For an authorized fix, change the cause and add a behavior-level regression
   test when the local test path is useful and proportionate. Use test-first
   only when a cheap, meaningful failing test can be demonstrated. Keep
   unrelated cleanup out of the change.
5. Rerun the original reproduction on the same surface and the relevant scoped
   checks after the final edit. A passing unit test on a different surface is
   supporting evidence, not proof that the reported symptom is gone. Mark any
   unrun or inconclusive check explicitly.
6. Review the diff for unintended behavior, duplicated logic, and remaining
   risks. Return Yamato's Code Result Packet with symptom, cause or strongest
   remaining hypothesis, changed files, verification evidence, and limitations.

For a read-only investigation, stop after an evidence-backed answer. For a
requested bounded review-test-fix cycle, use `rtf-loop` as the execution
workflow and apply this skill's cause and original-surface checks within it.
For architecture prioritization, use `improve-codebase-architecture` instead.

## Boundaries

This skill does not grant permission to edit code, install packages, access
production or secrets, deploy, publish, open or merge PRs, use paid services,
or start subagents. Follow the task authorization and Yamato's role rules.
Do not assume Cursor commands, model names, multi-model panels, or automation
from upstream pstack are available in the current host.

Adapted from pstack's [engineering playbooks](https://github.com/cursor/plugins/tree/main/pstack)
and [bug-fix playbook](https://github.com/cursor/plugins/blob/main/pstack/skills/poteto-mode/playbooks/bug-fix.md)
(MIT). This is a scoped ForAI skill, not the Cursor plugin.
