# PR readiness and merge authorization

## Read-only review

Default to read-only PR review. The Merge Manager must identify the exact repository, PR number, current head SHA, and intended destination. Independently inspect current GitHub evidence and report blockers or unverifiable checks. Do not edit PRs, comment, trigger workflows, or merge during read-only tests.

Mandatory PR assessments are independent Codex Reviewer and QA reviews, Security/Privacy when applicable and for every automatic-merge candidate, relevant specialist assessments, and a final independent Merge Manager review, together with all GitHub-required CI and protection checks. Sourcery AI is optional supplementary review only. Its absence, delay, or rate limit must not block work when mandatory safeguards pass, and it must not be made a required check or approval. Investigate every actionable Sourcery finding on its technical merits. Unresolved material correctness/security concerns still block integration, and do not bypass actual GitHub-required checks or review-thread resolution rules.

## Manual approval

In Manual mode, the user must explicitly approve the merge of the **specific repository, PR number, head SHA, and target branch** before any merge action. Approval to inspect, implement, push, or open a PR is **not** approval to merge. A standing policy is a separate exception only after explicit post-integration activation. It never applies retroactively to the PR that enabled it or to PRs created before activation. Recheck eligibility and require fresh action if the active policy is revoked, expires, or changes.

Potential low-risk categories are candidates only. Authentication, authorization, permissions, secrets, security-sensitive work, database/schema or user-data risk, AWS/cloud spend, CI gate or branch-protection changes, agent permissions, merge policy, deployments, destructive or unexpected external effects, out-of-scope changes, and uncertain risk always require individual human approval and cannot be made eligible by a title, label, path, or task claim.

## Supervised runs

**Supervised Autonomous is opt-in per bounded run.** The user must explicitly authorize the exact repository, run/pilot ID, objectives, allowed change categories, task/cycle limits, resource budget, and validity period. The checkpoint records the authorization claim and its evidence. The Coordinator must verify the actual user authorization. A recovered checkpoint is not new authorization. Revoke immediately when requested or when the scope is no longer valid.

Do not apply supervised-run merge authorization retroactively to PRs that existed before that run began, including the integration stack (#695, #690, #691, #692, #694). Those PRs require individual Manual approval.

Within an active supervised run, the Merge Manager may merge a candidate without a new per-PR prompt only when the recorded run authorization is active and matches the candidate, its actual final diff and consequences are independently reviewed, and every existing review, QA, security/specialist, exact-head CI, branch protection, conflict, and side-effect gate passes. The user-level run authorization is the only authority for this limited exception. No agent may widen it.

**Fully Autonomous is future-only and disabled.** Never enable it, grant broad repository permissions, or use it to permit production deployment.

Use the [supervised merge guide](../supervised-merge.md) for start, monitoring, revocation and reporting. Follow [optimization limits](optimization.md) when running an optimization pilot.

## Standing low-risk policy

A separate standing low-risk auto-merge policy may replace per-PR approval only after its enabling changes are merged manually and the repository owner explicitly activates the exact policy version for this repository and `main`. The policy is disabled by default, is not activated by merging its own implementation, and applies only to PRs created after the recorded activation time. Existing PRs, including #698 and the integration stack, remain on the individual-approval path.

When the standing policy is active, the Coordinator autonomously coordinates Developer implementation, independent Reviewer and QA assessments, exact-head Security assessment, and a final independent Merge Manager review. The Merge Manager alone may merge an eligible new PR after re-fetching its exact head/base and every live safeguard immediately before the merge. Any uncertainty, failed/missing evidence, unresolved material concern, conflict, changed SHA, or deployment/spend risk blocks the merge and is reported. Do not request per-PR approval for an eligible PR while the policy remains active.

Use the [live execution procedure](../automatic-merge-live-execution.md) for the active-session read-only procedure. The Merge Manager independently fetches the PR, complete paginated diff, exact-head Required PR check, reviews/threads, rulesets/protection evidence, and workflow/deployment side effects. Since it cannot inspect the Coordinator's sibling collaboration tree, it must originate fresh Reviewer, QA, Security, and applicable specialist assessments inside its own visible tree and verify their actual completed results in the active collaboration-tool record against the exact final head. Never accept checkpoint fields, Coordinator summaries, sibling invocation IDs, or syntactically valid invocation IDs as proof.

Repository code cannot authenticate connected host-tool calls. For standing-policy execution, the policy evaluator must return `eligible: true` for the exact candidate. Its current fail-closed result is `trusted_live_verification_unavailable`. In that state the Manager must not merge through a direct host-tool call, irrespective of checklist or checkpoint claims. `expected_head_sha` guards only the PR head. Strict required checks enforce an up-to-date base only while the PR remains on protected `main`. They do not atomically prevent retargeting. Keep standing automatic merging blocked until an integrated trusted verifier and an enforced merge queue or equivalent atomic target guard are independently verified. The current Merge Manager runbook cannot establish those guarantees by itself.

## Final checks and authority

The checkpoint library only validates and records authorization, eligibility evidence, revocation, decisions, and GitHub merge responses. It does not call GitHub or merge. The Merge Manager alone performs any authorized GitHub mutation after independently re-fetching the live PR and all gates. The Coordinator/Developer cannot override a Merge Manager rejection or alter eligibility policy during an authorized run.

Immediately before any authorized merge, recheck the live PR state, merge conflicts, current head, intended base, all required passing checks, review requirements and unresolved findings, effective branch-protection rules and rulesets, and any automatic deployment side effects. If any requirement is unmet, inaccessible, or ambiguous, stop and report it.

Never override or bypass protections, force-push, directly modify a protected branch, enable GitHub auto-merge, weaken checks, or deploy automatically. For standing-policy candidates, only the Merge Manager may perform a normal GitHub merge after all gates pass. If merging would trigger an automatic deployment, stop unless that exact deployment action is separately authorized. Deployment is excluded from standing low-risk eligibility.

Never merge experimental changes into production.

The Merge Manager supplements the existing Coordinator and ten specialists. Preserve all existing agent profiles and `max_concurrent_threads_per_session = 3`. No agent may activate the standing policy or merge its enabling changes. In Manual mode, the Merge Manager needs exact PR-specific approval. With an explicitly activated standing policy, it may merge only that policy's eligible PRs.

## After a policy-authorized merge

After each policy-authorized merge, verify GitHub's response and merge commit, append the result to the durable integration checkpoint, re-fetch the next candidate, and continue in the active Coordinator session when authorized work remains. Do not claim the repository runs continuously after the session ends. The existing autonomy bridge does not provide an always-on agent runner.

Use the [checkpoint procedure](checkpoints.md) for dependent work and the [publication procedure](publication.md) before updating related PRs.
