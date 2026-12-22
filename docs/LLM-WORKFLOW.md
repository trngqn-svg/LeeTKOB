# How we work with coding assistants

For a short demo, start with [the C++ scope fix](#why-we-rejected-a-file-wide-list-of-names). Show the failing tests, the change that made them pass, and a case where the checker must still report a violation. Then compare the two CI attempts below.

We use Claude Code and Codex to help develop LeeTKOB. Gemini has a separate role inside the product. It evaluates semantic constraints and returns a verdict and evidence. The TA sets deductions and reviews disputed results before publication.

## How we handle a change

1. **Define the expected behaviour.** The task owner identifies the requirement and the observable result. Give the assistant [the repository rules](../AGENTS.md), the relevant [design decisions](DECISIONS.md) and the affected code. For an API change, read the [contracts](contract/) and commit any behaviour change there first.
2. **Set boundaries.** Check [permissions](PERMISSIONS.md) before delegating. [Claude Code settings](../.claude/settings.json) enforce tool restrictions for Claude Code. Other assistants need their own controls. Keep credentials out of prompts and use synthetic examples when discussing student code.
3. **Choose a design.** Ask for alternatives and a case that would break each one. The developer chooses the trade-off and records any change to the assistant's suggestion.
4. **Reproduce the problem.** For a regression, write a test that fails on the old code. Check that it fails for the expected reason and commit it before the fix. Contract tests take their expectations from the contract. Unit and contract tests use a fake model.
5. **Verify the patch.** Inspect the diff, rerun the targeted tests, then run the checks below. Keep the evaluator and published labels unchanged. If a test itself is wrong, explain why and correct it in a separate commit without source changes.
6. **Review and merge.** Group related local commits into a PR. Reviewers check the patch and [CI](../.github/workflows/ci.yml), including the Docker sandbox, secret scan, offline checker and real-model evaluation. [CODEOWNERS](../.github/CODEOWNERS) identifies reviewers for protected paths. Wait for required checks and reviews before merging.
7. **Record what happened.** In [AI-LOG](../AI-LOG.md), name the tool and task, what was kept, changed or rejected, who made the decision, and the test, commit or run that supports it. Label local results, CI results and observations from a deployed build separately.

## Evidence to open during the demo

| Question                           | Open these records                                                                                                                                                                                                                       | What to show                                                                                                                                                |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who defined appeal behaviour?      | [Appeal contract](contract/create-appeal.md), [PR #60 commits](https://github.com/trngqn-svg/LeeTKOB/pull/60/commits)                                                                                                                    | Follow the contract in `a4bd709`, the tests in `0d2b4ed` and the implementation in `689e70c`. Show the response to an appeal before Publish.                |
| How did we catch a false positive? | [Test commit](https://github.com/trngqn-svg/LeeTKOB/commit/fcc8d5c), [fix](https://github.com/trngqn-svg/LeeTKOB/commit/4d4caf1), [PR #61](https://github.com/trngqn-svg/LeeTKOB/pull/61)                                                | Compare the scope of a range variable with a library call after the loop.                                                                                   |
| Did a model change actually work?  | [PR #62](https://github.com/trngqn-svg/LeeTKOB/pull/62), [first run](https://github.com/trngqn-svg/LeeTKOB/actions/runs/50774731768/attempts/1), [second run](https://github.com/trngqn-svg/LeeTKOB/actions/runs/50774731768/attempts/2) | Compare API outcomes and recall on the same commit. The second run followed a credentials update. The logs cannot establish the cause of the first failure. |
| What did the developer change?     | [Budget tests](../tests/unit/pipeline.test.ts), [worker configuration](../src/judge/pipeline.ts), [decision log](../AI-LOG.md#2026-12-21--pa5-shared-lab-budget)                                                                         | Compare `git show a912dfb` with `git show ce7f5ae`. One default applies across models. An explicit zero still prevents semantic calls.                      |

### Why we rejected a file-wide list of names

Suppose a student names a loop variable `sort` and calls the library function `sort` after the loop. A file-wide list would exempt both occurrences. We chose to track declarations in their C++ scopes. In [the regression tests](../tests/unit/hard-rules.test.ts), look for `restores lookup after`. The assertion checks the exact line of the later call, so flagging the variable itself also fails the test.

The original 74 tests passed. Adding 36 cases exposed 29 failures. After the fix all 110 passed, including the 55 published ban-list pairs. This covers the examples we could reproduce. We cannot identify which private held-out cases failed in PA#4.

### When our checks fell short

- In the November 8 harness entry in [AI-LOG](../AI-LOG.md), a pipe hid a formatter failure. [AGENTS.md](../AGENTS.md) now requires reading the check's own exit status.
- During PA#4, some PRs merged while the real-model check was red. The [PA#4 hand-in](https://github.com/trngqn-svg/LeeTKOB/blob/pa4/SELF_ASSESSMENT_REPORT.md) records the quota incident. A workflow file alone cannot prove that a PR passed review. Open the actual checks and review history for the commit being discussed.

## Reproduce the local checks

From a checkout with dependencies installed, run each command separately. The first two commands focus on the examples above.

```sh
npm test -- tests/unit/hard-rules.test.ts
npm test -- tests/unit/model.test.ts tests/unit/pipeline.test.ts
npm run lint
npm run format:check
npm run typecheck
npm test
```

The default suite skips the nine Docker sandbox tests. Use the sandbox job for those results. Use the real-model job for provider outcomes and evaluation scores. During the oral, open the records in advance, close the assistant and explain the changes you contributed.
