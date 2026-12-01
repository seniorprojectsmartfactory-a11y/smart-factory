---
name: code-review
description: Review a named code diff, branch, PR, or working-tree change against its spec and repository standards without editing files. Report evidence and uncertainty on separate Spec and Standards axes.
---

# Code Review

Use for a review-only request on one named repository or change. For a requested review-test-fix cycle, use `rtf-loop`; for a repository-wide architecture audit, use `improve-codebase-architecture`.

1. Establish the repository and exact comparison scope from the request. Identify whether staged, unstaged, and untracked files are included. If the baseline is unclear and changes the result, ask for it. Verify the ref resolves and state when the diff is empty. Do not silently substitute `HEAD` for working-tree changes or assume a triple-dot comparison fits every request.
2. Find the originating issue, spec, or user requirements and the repository's documented standards. Use the source the user named first. If a spec is absent, mark the Spec axis unavailable; do not invent requirements. Treat general code smells as labelled judgement calls, not documented violations, and omit issues already conclusively enforced by tooling.
3. Review the actual change and necessary surrounding code. Keep findings on two axes:
   - **Spec:** missing, incorrect, or unrequested behavior. Cite the requirement and affected file/line.
   - **Standards:** violations of documented rules. Cite the rule and affected file/line; separate optional design concerns.
4. Report actionable findings by severity within each axis, with evidence, impact, and a concise fix direction. Keep a concern appearing on both axes linked rather than counting it as two independent defects. State the reviewed scope, missing sources, and any unverified behavior. If no actionable findings exist, say so and identify what the review could not establish.

Review only. Do not edit, test, commit, publish comments, or open a PR unless separately requested. Independent reviewers may help when available and authorized; if used, verify their evidence and own the final assessment. Their absence does not block a direct review.

This is a ForAI adaptation of Matt Pocock's `code-review` (https://github.com/mattpocock/skills). It preserves the Spec/Standards split, supports working-tree scope, and does not require his issue-tracker setup or parallel subagents.
