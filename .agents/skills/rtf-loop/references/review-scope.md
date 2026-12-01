# Review scope

Record committed, working-tree, or explicit-file scope. A baseline alone does
not specify whether work in progress is included. Read affected files and context.
Do not stage, commit, stash, or reset user files merely to make them visible.

## Git

- Verify the baseline with `git rev-parse --verify <ref>`. Handle arguments safely;
  never interpolate untrusted issue text into shell commands.
- Committed branch changes: `git diff <ref>...HEAD` compares with the merge base.
  Record that commit and `git log <ref>..HEAD --oneline`. This excludes staged,
  unstaged, and untracked work. Empty output does not prove a clean working tree.
- Working tree versus baseline: `git diff <ref>` includes the final tracked state
  relative to that ref. For branch-relative review, resolve the merge base first
  and use that exact commit. State the choice.
- Use `git status --short`, `git diff --cached`, and `git diff` as needed to
  distinguish index and working-tree changes, including files changed in both.
  Do not add overlapping diff counts as if they were independent changes.
- Enumerate new files with `git ls-files --others --exclude-standard`; read relevant
  untracked files, including tests, within target scope. Tracked diffs omit them.
  Exclude logs/build output and unrelated or sensitive files; explain relevant
  exclusions. Use NUL-delimited filenames when automating and safe literal reads.
- Missing target/baseline: disclose rather than substitute a different branch.
  An explicit-file review may continue when appropriate.

## No Git / explicit files

Review current named files against spec and standards. State historical-diff
coverage is unavailable. New files can be reviewed without tracker/repo setup.
