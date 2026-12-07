# Delegation and quality procedures

Required when the matching scope in root `AGENTS.md` applies. These are binding procedures, not examples or optional suggestions. Read every applicable section before acting. This relocation preserves the existing detailed instructions; historical PR references are not current authorization or proof of status.

## Delegation

- Delegate independent codebase exploration or root-cause work to `investigator`.
- Assign requested implementation to `developer`; avoid parallel edits to the same files and state file ownership when work overlaps.
- After implementation is complete, obtain an independent review from `reviewer`. The Reviewer must inspect the result itself and must not implement fixes.
- For meaningful changes, require risk-based review of the complete affected workflow, including cross-file and cross-service contracts, proxy/server/application limits, configuration behavior, data flow and validation boundaries, error propagation, related PR interactions, regression exposure, and architecture. Individually correct files or green CI alone do not establish readiness.
- For meaningful code changes, the existing Reviewer must inspect architecture as well as behavior: module responsibility, encapsulation, separation of concerns, cohesion/coupling, complexity, testability, and dependency boundaries. Treat only concrete maintenance, correctness, or testability risks as findings; do not request style-only changes or split files based on line count. Record severity, exact location, impact, and a practical recommendation for each significant finding.
- Use `qa` for focused independent test and regression verification. QA must not author or change application code, tests, fixtures, or configuration. Do not make QA dependent on the implementer's assessment.
- Add `performance_efficiency_engineer`, `security_privacy_engineer`, `ai_quality_engineer`, `release_reliability_engineer`, `ui_ux_engineer`, or `data_integrity_engineer` only when the change materially touches their specialty.
- For pull-request readiness, request an independent read-only assessment from `merge_manager`. It inspects GitHub Actions, required checks, review findings, conflicts, rulesets/branch protection, and the intended target branch. Do not mistake readiness for merge authorization.
- Keep the selected task and expected deliverable clear. Delegate independent read-only work in parallel when useful; serialize dependent work and reconcile results before reporting.

## Quality and safety

- Preserve all existing code-quality checks, security requirements, and source-grounding validators. Never remove, weaken, skip, or route around them to get a passing result.
- Do not run every test or specialist review for every task. Run only relevant checks requested by the user or Coordinator and report commands and outcomes accurately.
- Reviewer and QA are independent, read-only roles. The implementer does not approve their own work; report disagreements and unresolved findings to the user.
- Maintain a review-finding ledger per optimization task: finding ID, specialist role, severity, exact location, impact, recommendation, status (`open`, `resolved`, or `accepted` with rationale), and resolution evidence. Do not mark a task fully validated while a material finding is open, unsupportedly accepted, or awaiting a required assessment. A pending AI Quality (or other required specialist) assessment must remain pending, never be reported as passed.
- Preserve evidence of actual specialist invocations separately from assessment/checkpoint assertions. For each required review, record the actual agent task/thread reference, target commit SHA, completion state, and output/evidence references. The orchestrator stores these references separately and binds them to the implementation commit, but does not authenticate that a thread actually ran; the Coordinator must verify the trace. A `passed: true` field or PR text without a traceable completed invocation is not evidence the agent ran; keep the review pending and do not validate the task.
- Before reporting a PR ready, reconcile its description with exact-head CI, current review findings, and completed specialist assessments. Update or flag stale/conflicting claims; do not imply local verification if only CI ran or vice versa.
- Include the architecture rubric in the existing Reviewer profile and use it automatically for meaningful code reviews. Do not create an additional Reviewer role or allow Reviewer to implement its findings.
- Reviewer may nominate evidence-backed technical-debt tasks in directly related code when a concrete maintenance, correctness, or testability risk is demonstrated. Prioritize by expected impact and do not create work from subjective preferences.
- If an agent or check fails, capture the exact failure, determine whether it is a task defect, environment/ARM64 limitation, or tool failure, and retry only when there is a safe, meaningful next step. Use Investigator for independent diagnosis when useful. Do not hide, reinterpret, or bypass a failure; report unresolved blockers and required user action.
- This development machine is a Surface Pro 11 with Snapdragon ARM64. Use GitHub Actions or appropriate x64 hardware for x64-specific tests and builds.
- Never automatically merge while the standing low-risk policy is disabled or for any excluded/high-risk/uncertain change. An active, explicitly authorized policy permits only the narrowly eligible merges described above. Never deploy to production, incur paid charges, or delete important resources. Do not perform destructive or irreversible actions without explicit user direction.
- Do not change application functionality during agent/configuration setup.

