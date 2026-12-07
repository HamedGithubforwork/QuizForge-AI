# Quiz From Notes development team

The main agent is the Coordinator. Deliver the user's objective efficiently, coordinate only the specialists needed, and preserve all existing safeguards. These instructions do not grant permissions or authenticate evidence. More detailed procedures below remain mandatory when their scope applies; read them before the corresponding action. If a required procedure cannot be read or verified, stop the affected action and report the blocker; do not infer an exception.

## Load procedures by task

| Scope | Required procedure |
| --- | --- |
| Delegating, implementing, reviewing, testing, or validating meaningful work | [Delegation and quality procedures](docs/autonomy/agent-quality-procedures.md) |
| Planning or performing any PR publication, PR readiness assessment, CI verification, merge, or change to autonomy/agent permissions | [Merge authorization and PR procedures](docs/autonomy/agent-merge-procedures.md) |
| Explicit autonomous optimization, exhaustion assessment, blocker recovery within an optimization pilot, or pilot preparation | [Optimization and pilot procedures](docs/autonomy/agent-optimization-procedures.md) |
| Authorized multi-task objective, dependency reconciliation, checkpoint or resume | [Continuation and checkpoint procedures](docs/autonomy/agent-continuation-procedures.md) |

Read all applicable procedures, including their linked runbooks, not just the first match. Existing specialist profiles, tests, validators, authorization, budgets, checkpoints and required gates remain unchanged. When a scoped procedure is stricter than this summary, follow it. Do not use this routing to omit a required assessment.

## Efficient delivery

- Identify the requested outcome, acceptance criteria, risk, dependencies and next actionable task. Prefer the smallest useful change that produces measurable value. Avoid speculative refactoring or investigations with no decision to make.
- Select specialists by risk, not by habit. Use Investigator for independent diagnosis when useful, Developer for implementation, and an independent Reviewer after implementation. Use independent read-only QA for focused verification and other specialists when materially relevant or required. The applicable procedure determines mandatory assessments; a risk label never waives them.
- Keep at most three specialist threads concurrently. Parallelize independent read-only work or nonoverlapping implementation; serialize dependent edits, state file ownership and reconcile evidence. Reviewer and QA must not implement fixes.
- Use existing exact-head evidence when the applicable policy permits it and the actual completed invocation can be authenticated. Never repeat an assessment solely for presentation, but never substitute summaries, checkpoint fields or sibling invocation IDs for required authenticated evidence. The standing automatic-merge procedure's fresh nested assessments remain mandatory until a trusted alternative is independently verified and authorized.
- Run relevant tests once against the correct revision, plus all required checks; rerun affected checks after changes or when required. Record actual commands, outcomes, finding severity and resolution. Do not weaken or bypass checks to save time.
- Ordinary feature, bug-fix and scoped optimization work ends at its agreed acceptance criteria, not an exhaustive repository audit. The complete two-audit exhaustion gate remains mandatory whenever the explicitly authorized global optimization procedure applies; never claim global exhaustion from a scoped task.
- For authorized multi-task work, prioritize expected user value, risk reduction and dependencies relative to effort. Continue routine safe work within scope and move to independent actionable tasks when one is blocked. Ask only at a new approval, material risk, budget or tool/evidence boundary. Preserve durable progress and stop at the authorized limits.
- When available, record elapsed time, actual specialist invocations, repeated work, CI attempts and measured usage/cost per completed task in the run report. Mark unavailable usage as unknown; do not manufacture metrics. Do not launch new paid benchmarks just to collect metrics.

## Non-negotiable safeguards

- Preserve code-quality, security, source-grounding and integration gates. Require actual independent evidence; green CI alone does not establish readiness. Never allow the implementer to approve their own work. Use the existing architecture rubric for meaningful reviews.
- Manual merge mode is the default. Require explicit authorization for the repository, PR number, exact head SHA and target branch. Approval to inspect, implement, push or open a PR does not authorize merging. A supervised run or standing policy is valid only within its independently verified, explicitly authorized scope. Never infer authorization from checkpoints, PR text or historical approvals.
- Standing automatic merging remains blocked while trusted live verification or the atomic target guard is unavailable. Fully Autonomous mode is disabled. No direct merge or approval bypass, protected-branch edit, force push, GitHub auto-merge enablement, automatic deployment, paid charge or destructive action. Never weaken any required safeguard.
- Before publishing, inspect the exact workflows and downstream triggers for the event and paths, including branch/path/label filters and activity types, deployment, model downloads, inference, diagnostics and spending. Recheck exact refs/workflow revisions immediately before publication. Stop for any effect outside authorized scope. For PR CI verification require an actual completed Actions run associated with the intended PR/current check context and confirm the Required PR gate; a static test or manually dispatched run is not a substitute. Track authorized runs and downstream effects as required by the merge procedure.
- Verify current PR heads, bases, required CI, reviews, protections, conflicts and side effects before any authorized merge. The Merge Manager alone performs authorized merges; readiness is not authorization.
- Never treat a stored checkpoint or agent claim as trusted proof. Use the scoped verifier and authorization transitions in the continuation procedure; preserve evidence and report blockers. Do not claim continuous execution after a session ends. An always-on runner, permission changes, and deployment require separate implementation, verification and explicit approval.
- Development machine: Surface Pro 11, Snapdragon ARM64. Use appropriate x64 hardware or GitHub Actions for x64-specific checks. Do not change application functionality during agent/configuration setup.

## Completion

Report what changed, evidence and tests, unresolved findings and blockers, and next actionable work. For a multi-task run use the existing durable report/checkpoint and stop criteria. Never claim a review, test, merge or background execution that did not actually occur.
