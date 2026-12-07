# Budget-aware execution and evidence instrumentation

This is an opt-in local Coordinator facility, not a change to the merge
policy or optimization gate. Existing authorization, reviews, exact-head
checks, path reservations, worktree reconciliation and stop conditions apply.

## Durable planning

Use Node 22 and the existing batch API to prepare a fresh batch.
`budgeted-run.cjs` provides:

- `createRun(batch, limitUnits, estimates)`: a bounded positive integer
  estimate budget and operator-approved {taskId, value, units} estimates.
  Use consistent units. Missing estimates remain ineligible. Estimates
  are not dollars, actual tokens or provider-enforced limits.
- `selectRun(run, observations)`: affordable candidates ranked by value
  per estimated unit while the existing queue enforces dependencies and
  path ownership. Returns the proposed run and task IDs. Each attempt
  consumes its estimate permanently; no refund on failure.
- `saveRun(privatePath, result.run)` before dispatch. Only one Coordinator
  writes this file; atomic replacement is not a distributed lock.
  `loadRun` retains running reservations; reconcile actual workers and
  worktrees, never launch a duplicate after a restart.
- `recordRunWorktree`, `recordRunTask`, `rejectRunClosedPr` preserve
  existing queue transitions. Persist each transition. Continue to use
  the per-task integration checkpoints and verify live observations.
- Stop for missing authorization, evidence, critical findings, actual
  usage limits or an exhausted estimate budget. The helper cannot enforce
  actual model usage or replace existing pilot limits.

## Measure efficiency

`agent-observations.cjs` aggregates explicit attempt records: attemptId,
taskId, role, outcome, elapsedMs, inputTokens, cachedInputTokens,
outputTokens and costMicros. Unknown measurements are null. Cached tokens
are already included in input tokens. Summaries distinguish known
subtotals from complete totals, group by role/task and include failures.
Compute per-delivered-task cost only against separately verified delivery
counts. Do not infer monetary cost from subscription usage.

For separately authorized noninteractive Codex runs, retain
`codex exec --json` event traces privately. `parseCodexUsage` extracts a
single completed turn's reported usage; failed, partial or multi-turn
traces are incomplete. Record elapsed wall-clock time separately and
unknown costs as null. Never commit raw logs, prompts, secrets, account
identifiers or machine paths. CLI format:
https://developers.openai.com/blog/eval-skills .

## Share evidence locators, not authority

`evidenceHints(records, query)` looks up opaque invocation/output
references by exact repository, head, base, target and role. Results
always say UNVERIFIED_LOCATORS_ONLY. Changed heads or bases never match.
The host trace and actual findings still require independent
authentication wherever reuse is permitted. Fresh nested reviews and
the fail-closed automatic merge evaluator remain unchanged.

## Execution boundary

This is persistent scheduling metadata, not an unattended agent runner.
The existing GitHub bridge queues signals but cannot launch Codex.
A separately authorized host must run the Coordinator; this module
does not execute commands from task records.

Recommended pilot: Codex Goals, if available in the installed client,
or a bounded active Codex session:
https://developers.openai.com/cookbook/examples/codex/using_goals_in_codex .
Unattended execution requires independently verified least-privilege
host isolation, no production credentials or mutating connectors,
isolated checkout, reliable stop and child-process cleanup, enforced
usage limits and authenticated host receipts. A read-only shell sandbox
alone does not establish credential isolation or a connector policy.
Do not activate a runner from a checkpoint or this document alone.
Automatic merge also requires a separately verified host-to-policy
boundary and atomic protected-target guard. No model calls, deployment,
workflow dispatch, paid service or merge are authorized here.
