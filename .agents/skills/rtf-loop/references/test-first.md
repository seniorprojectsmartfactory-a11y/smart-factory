# Optional test-first mode

Use for an authorized new behavior or regression with an observable contract.
Record the public interface and expected behavior first. Reuse agreed context;
ask only about consequential unresolved choices.

1. Select one behavior. Expected results come from the spec or worked examples,
   not a copy of the implementation algorithm.
2. Add one test at the public interface. Prefer real local collaborators; mock
   external boundaries only when needed.
3. Observe the intended behavioral failure. Runner/import failure alone does not
   demonstrate the missing behavior; establish a runnable public interface.
4. Implement minimally, then run the test and relevant existing regressions.
   Repeat only for the next behavior in scope.
5. Keep refactoring separate from proving behavior; retain tests and verify any
   authorized refactor. Run the agreed full suite on the final implementation.

Do not batch speculative tests before learning from a slice. If a new test already
passes, record existing behavior, not a red-green cycle. Do not weaken tests for
green. If a test conflicts with an explicitly changed requirement, explain the
mismatch and update it within that scope.
