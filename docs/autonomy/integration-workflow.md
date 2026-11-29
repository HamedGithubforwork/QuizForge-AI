# Durable integration workflow

`integration-coordinator.cjs` is a small state machine for Coordinator-led,
multi-task repository objectives such as reconciling dependent pull requests.
It stores a versioned checkpoint, selects the next eligible task after a task
completes or blocks, and can be resumed in a later Codex session. The module
does not call agents, run commands, inspect GitHub, push commits, merge, deploy,
or infer permission. The Coordinator performs those actions only when already
authorized and records the resulting evidence.

## Continuation behavior

Create the workflow with a unique objective ID, an explicit selection budget,
and the known task/dependency graph. Keep task IDs stable between sessions.
Ordinary tasks begin `ready`; merge tasks begin `awaiting_approval`. A task is
eligible only when it is ready and every dependency is completed. Priority
breaks ties deterministically by task ID. Completing or blocking a task picks
the next eligible task as part of the same state transition, so the Coordinator
can continue within the active session without another user prompt. A blocked
task is preserved and does not stop unrelated ready work.

After every meaningful transition, save the checkpoint to
`docs/autonomy/integration-checkpoint.json` with `saveCheckpoint`. The writer
uses an exclusive lock, an atomic rename, and a revision check; stale writers
fail closed. For completion, blocker, approval, retry, and PR-scope transitions,
prefer `transitionAndSave`: it applies one allowlisted transition to a copy,
persists completion and the automatically selected next task atomically, and
returns that next task only after the checkpoint write succeeds. Commit the
checkpoint together with any code changes whose state must survive GitHub-based
handoffs. Keep evidence in sanitized references and do not put prompts, model
responses, secrets, or private user data in it.

The committed integration checkpoint remains revision 24 and is a historical handoff snapshot. It still contains stale pending-approval scopes for PRs #690 and #691; those fields are audit claims, not merge proof or authorization. GitHub records #690 merged at `2ebca6983ec10000d44c94d0168b3a0dd107f30f` and #691 merged at `62530b21f652be9dd174f13e58a6ef06e989ed6e`. This verifier update adds both exact merge facts to the canonical graph so the trusted provider can re-fetch their PRs, merge parents, and ancestry on every resume. It does not change or authenticate checkpoint approval/status claims. The checkpoint's standing automatic-merge policy remains `disabled`, with no activation events. Re-fetch live GitHub state before using any checkpoint scope or result.

The prepared dependency order is PR 690 → PR 691 → PRs 692 and 694; PR 698 is independent. The PR scopes below are historical snapshots, not current readiness evidence.

### Historical merge reconciliation trust boundary

`integration-checkpoint.json` is an editable handoff/audit record. Its task
statuses, approval objects, event history, merge SHAs, URLs, or hashes never
prove that GitHub merged a PR and cannot independently release dependent
work. The Coordinator's only repository-code path that can count historical
merge dependencies is `resumeWithTrustedGitHub` or
`transitionAndSaveWithTrustedGitHub`; each call recomputes evidence through a
fixed, read-only HTTPS GitHub REST provider. Historical verification fetches
the task graph at the exact current protected-`main` SHA and compares its raw
bytes with the process-rooted SHA-256 pin
`ced00d5a331a64a306a602ff7c2e06f757674cb202fff18fcd8b275e7cafc1af`. It also
requires source commit
`d0d1ea289c05058371482cbb1521f07d478a1251` to be an ancestor of protected
`main`. That graph/checkpoint-scope commit precedes the verifier-pin commit in
the reviewed PR, so it can be pinned before the PR's eventual merge commit
exists. It updates the canonical graph and aligns the two checkpoint PR #691
target fields; only the canonical graph file's raw bytes are SHA-256-pinned.
The checkpoint remains an editable audit record and is not part of the trust
pin. **This PR must be merged with GitHub's normal merge-commit method.** A
squash or rebase would drop or rewrite the pinned source commit, causing the
verifier to fail closed after merge. The normal merge commit preserves that
source commit as an ancestor of protected `main`. The exact GitHub Contents API
blob is 3,806 bytes. Hash those raw GitHub blob bytes; a Windows CRLF checkout
has different bytes and must not be used to compute this value. The Git blob
SHA-1 is an integrity check, not an approval claim.

After matching the pinned graph, the verifier compares all task IDs, dependency
edges, kinds, and PR repository, number, and target branch against the
checkpoint. It verifies each historical PR's repository, exact head, target,
merged state and merge SHA; checks the exact merge-commit parent pair and
ancestry on current `main`; then re-fetches `main` to reject a moving target.
Every session resume and trusted transition repeats these live reads. No
checkpoint claim, caller-provided provider, token, or GitHub write is used.

This is a history-only trust boundary. It proves facts about public GitHub PRs
and binds them to the pinned task graph; it does **not** prove that current
ruleset bypass actors are absent. GitHub's public ruleset response omits that
field, so any operation that requires the bypass guarantee, especially future
merge evaluation or execution, must continue to block until that information
is authenticated. The automatic-merge provider remains disabled. Historical
verification cannot authenticate user approval or authorize a merge.

The graph pin is process-rooted, not cryptographically external to the
repository. The threat model trusts the repository owner and exact, manually
authorized changes to protected `main`, while treating checkpoint edits and
unmerged PRs as untrusted. Any future change to the task graph, pin, or
verifier must receive a separate PR review and explicit user authorization for
that exact PR/head/base before integration. A malicious owner/admin or an
unauthorized direct update to `main` could change both graph and pin; this
design does not defend against that stronger threat. Because the ruleset
requires no formal approving review, GitHub itself does not enforce the human
approval step described here. If that process trust is insufficient, use an
external trust anchor or a host-issued verifier capability instead of
loosening the check.

For the `autonomous-integration` objective, ordinary checkpoint loading,
`begin`/`advance`, or non-trusted transitions cannot use completion statuses
to release dependencies. The trusted path binds its ephemeral evidence to a
data-only fingerprint of the returned workflow; changed state, accessors,
serialization hooks, proxies, or an edited persisted checkpoint invalidate
it. It also snapshots the transition operation before network reads and
rechecks both state and checkpoint before saving under the checkpoint lock. A
new trusted resume is required before proceeding.

The canonical graph is accepted only when protected `main` contains the
process-pinned bytes and approval-source commit. A changed graph digest,
missing graph, failed PR observation, API outage, or changed main SHA fails
closed for affected dependencies. Independently eligible work may continue
once the pinned graph is established, even when an individual PR merge cannot
be verified. Every new session and trusted transition fetches again; trust is
in-memory only and bound to an unchanged state snapshot. Mutating a returned
state invalidates it and requires a fresh resume from the persisted
checkpoint. This bounded verifier
authenticates historical merge facts for dependency
continuation. It does not authenticate user approvals, specialist invocation
claims, candidate checks, or any automatic merge decision, and it has no
merge endpoint. Automatic merging remains disabled.

- PR #690: head `190f6d98ca59baedddf9e7242bb8c3e63de4ec38`, target `main` at `4213fe2b7160bdc2e12c5e9661611544e251ae48`, gate run [42692660221](https://github.com/HamedGithubforwork/QuizForge-AI/actions/runs/42692660221) passed.
- PR #691: head `baddbbc98c5a14bc14f664a01f2d79390e9d70c9`, target PR #690's branch at `190f6d98ca59baedddf9e7242bb8c3e63de4ec38`, gate run [42695584837](https://github.com/HamedGithubforwork/QuizForge-AI/actions/runs/42695584837) passed.
- PR #692: head `8dda007e79afe77dc77a5c186e6e16ab1fa1cc6b`, target PR #691's branch at `baddbbc98c5a14bc14f664a01f2d79390e9d70c9`, gate run [42697462238](https://github.com/HamedGithubforwork/QuizForge-AI/actions/runs/42697462238) passed.
- PR #694: head `03eb7c038c972fb49909019d846c02a69767b18f`, target PR #691's branch at `baddbbc98c5a14bc14f664a01f2d79390e9d70c9`, gate run [42698118455](https://github.com/HamedGithubforwork/QuizForge-AI/actions/runs/42698118455) passed.
- PR #698: at the last published pre-remediation head `9a9d18c136bb6b5ba0d4566b32eaf906d322e82f`, target `main` at `4213fe2b7160bdc2e12c5e9661611544e251ae48`, Required PR gate [run 42729730494](https://github.com/HamedGithubforwork/QuizForge-AI/actions/runs/42729730494) passed. This run is historical and does not verify the current PR changes in this revision; a new exact-head Required PR gate must pass and supersede it.

Every unmerged PR remains draft or unapproved in the checkpoint, with null merge authorization. Exact-head CI is not formal GitHub review. The current #691 branch merge is conflict-free; #692 preserves numeric grading, and #694 preserves recovery safeguards. The #698 candidate runs both autonomy suites when relevant and adds a dormant standing low-risk auto-merge policy; neither change becomes active on `main` until #698 is separately reviewed and manually integrated. Any later activation requires separate explicit owner authorization and a verified policy implementation merge SHA. PR #692 also triggered Lightsail validation-only and a local Docker image build; the release build and ECR push jobs were skipped, and no deployment or image publication occurred. Mutation runs for these PRs were skipped.

Checkpoint scopes are snapshots, not a substitute for re-fetching live PR state. Before any merge, re-check the current PR, base/head, exact required check association, formal review requirements, conflicts, rulesets, and side effects. Completing reconciliation never unlocks a merge. The current blocker is specific: explicit merge authorization for PR #690 at its exact current head/target is required to proceed with the dependency chain. No other PR is authorized for merge.

The checkpoint retains earlier PR base reports and events as historical evidence. Current `main` is `4213fe2b7160bdc2e12c5e9661611544e251ae48`. The workflow is `blocked` with `stopReason: no_actionable_task`; all remaining unmerged merge tasks remain `awaiting_approval`. It is not complete or exhausted. This workflow is not a grant of standing merge permission.
## PR 695 deployment and merge record — 2026-11-09

Before integration, the repository owner reported uninstalling the Vercel,
Render, and Cursor GitHub Apps and confirmed the repository has no webhooks.
The Render connection independently reported service `quizforge-ai-api` with
`autoDeploy: no` and `autoDeployTrigger: off`. GitHub workflow inspection found
no merge-triggered deploy workflow in the PR diff. The Vercel and repository
webhook settings were owner-confirmed rather than independently read through
the available GitHub API; no old Vercel account access was required. The
former Vercel/Render canary workflows are absent; the remaining opt-in test
requires explicitly configured trusted HTTPS endpoints. The active AWS
production canary was not modified. A separate local Vercel-retirement branch
contains the focused code/doc cleanup at local commit
`dd63e0404864b965c9ce49dc093242a4fc19c284` (branch
`codex/retire-vercel-canary-20261109`). It removes hardcoded legacy canary
hosts, requires a trusted exact-host allowlist, and disables canary traces,
screenshots, and video. Focused Playwright configuration tests passed 6/6 and
the canary discovery command listed one test without contacting an endpoint.
That branch remains local and was not part of PR #695.

PR #695's description was reconciled before merge to match its live
`draft: false` state and exact-head CI evidence; unsupported claims of
untraceable independent assessments were removed.

### PR 695 merge authorization 2026-11-09

The repository owner explicitly authorized merge of PR 695 at head
`176fc7961781d622519597a4c8268b33d40d4514` to `main`. The Coordinator
independently observed and bound the then-current base SHA
`46f3412f673b0522cc1dfce2769e7e8d7d9d6aff` in its exact-scope checkpoint;
that base SHA was not part of the user's authorization text. This is a
Coordinator transcription of user-provided authorization, not a GitHub review
or signed approval record. Immediately before merge, GitHub reported the PR open,
non-draft, mergeable, exact head/base unchanged, `Required PR gate` passing,
and the active `Protect main` ruleset satisfied. GitHub merged PR #695 at
`https://github.com/HamedGithubforwork/QuizForge-AI/commit/4213fe2b7160bdc2e12c5e9661611544e251ae48`.

Post-merge Actions run
`https://github.com/HamedGithubforwork/QuizForge-AI/actions/runs/42689434199`
passed on that merge commit. Observed run results were: CI succeeded and the
autonomy bridge was skipped. No deployment workflow ran.
The active integration checkpoint records the user authorization, merge SHA,
post-merge run, and immediate continuation to PR #690. This approval is only
for PR #695; every other PR remains unapproved for merge.

On session resume, load the checkpoint, independently re-fetch live PR heads,
bases, checks, reviews, conflicts, protections, and side effects, then call
`begin`. If a PR's approved head or target changed, its old authorization no
longer matches. Pass the verified scope to `refreshMergeScope`; this clears the
old approval, preserves it in the event history, returns the task to
`awaiting_approval`, and continues with independent work. Never infer current
GitHub state from saved evidence.

## Approval and stop rules

The coordinator never merges. It only allows a merge task to become selectable
after a recorded approval exactly matches repository, PR number, head SHA,
target branch, and action. Before any actual merge, the Merge Manager and
Coordinator must re-verify every live safeguard and exact-scope approval. A
missing approval leaves the merge task awaiting approval and the workflow
blocked only if no other eligible task exists.

Selection budgets are explicit and capped at 50. Task execution attempts are
capped at three (initial plus two evidence-distinct retries). A blocked task
can be retried only with new evidence, and a retry never reuses the same failure
evidence. Budget exhaustion is persisted as `budget_reached`; all terminal
tasks produce `completed`; no eligible work while blockers, approvals, or
dependencies remain produces `blocked`. These states are not interchangeable.

The checkpoint supports continuation only while a Coordinator session is
active or when a later session resumes it. It is not a background service and
does not claim to continue after Codex ends. The deterministic tests show that
the state machine selects and persists the next task; they do not demonstrate
an actual LLM Coordinator invocation or fresh-session agent execution. Resume
from the committed checkpoint instead of reconstructing completed work from
conversation memory.

## Transition sketch

```js
const workflow = createWorkflow({ objectiveId: 'integration-stack', maxSelections: 10, tasks })
await saveCheckpoint(DEFAULT_CHECKPOINT, workflow) // initialize once

// After verifying the result and storing a sanitized evidence reference:
const outcome = await transitionAndSave(DEFAULT_CHECKPOINT, workflow, {
  type: 'complete', taskId: workflow.selectedTaskId, payload: { evidenceRef },
})
// `outcome.task` is selected and committed in the checkpoint before it is returned.
```

Use the deterministic suite at `scripts/autonomy/test/integration-coordinator.test.cjs`
to verify automatic continuation, blocker fallback, scoped approval,
dependency reconsideration, checkpoint recovery, terminal completion, and
selection/retry limits.
