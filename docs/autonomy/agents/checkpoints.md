# Integration checkpoints

## Continue authorized work

For an authorized multi-task objective, use `docs/autonomy/integration-checkpoint.json` and `scripts/autonomy/integration-coordinator.cjs` as the durable task/dependency ledger. After each completed or blocked task, use the atomic `transitionAndSave` transition, inspect its returned next eligible task, and continue in the same active Codex session when authorized work remains. A blocked merge must not stop independent safe work. Never treat checkpoint approval as authenticated permission. Verify the user's exact repository, PR, head SHA, base ref/SHA, and action from live evidence before any mutation. Apply the [merge authorization rules](merging.md) to every merge. Before any merge decision, refresh live PR/CI/ruleset state and invalidate merge eligibility when any scoped head/base/target or policy version changes.

## Verify historical dependencies

| Policy | Requirement |
| --- | --- |
| Autonomy bridge runtime | Active session only |
| Checkpoint records | Audit claims only |
| Refresh on each historical resume | Pinned graph, scoped historical merge facts |
| Historical continuation | Read-only, no replay of old approval |
| History proves user approval | No |
| History authorizes a new merge | No |

Checkpoint task completion, approval, merge SHA, events, and evidence references are audit claims and never establish a GitHub merge. Historical-only dependency continuation may use only the Coordinator's explicit `resumeWithTrustedGitHub` or `transitionAndSaveWithTrustedGitHub` path. That path must verify the process-pinned canonical graph at the exact protected `main` revision and re-fetch the scoped historical PR, merge-commit, parent, and ancestry facts on every session/transition. It fails closed if graph identity, protected `main`, evidence, or scope cannot be verified. This read-only historical proof may release ordinary dependent tasks, but does not prove current ruleset bypass actors, Required PR gate configuration, user approval, or any authority to write to GitHub.

Without a trusted GitHub verification provider, the scheduler blocks pending merge tasks from starting and treats identifiable merge-shaped completion claims and their dependency descendants as unsatisfied. These records remain audit data, while independent tasks may continue. Only historical dependencies in the pinned graph qualify. Dependencies outside the pinned graph, and every actual merge, still require verifying exact user authorization in the active conversation. If unavailable, block the merge operation. Only an authenticated canonical task source or host verifier can detect a complete rewrite that removes all merge markers and alters the dependency graph.

## Stop and resume

Stop when the objective completes, a required approval or genuine blocker remains with no independent work, the explicit selection/retry budget is reached, or the Codex session ends. Save a resume checkpoint and state plainly that no work continues after session termination unless an authorized background runner exists.

## Local Qwen pilot prerequisite

Before starting, verify the complete historical integration chain recorded in `historicalMerges` in the [pinned task graph](../integration-task-graph.json), including every transitive dependency. Confirm integration on protected `main` and successful validation of the optimization checkpoint archive changes and their prerequisites. If any dependency, trusted merge evidence, or validation is missing or ambiguous, keep the pilot blocked. Follow the [pilot start requirements](recovery.md) separately.

For a new merge decision, follow the [live merge checks](merging.md).
