# Phase 0 Operating Policy

This policy records the current local implementation and initial pilot design
defaults. It does not authorize a public deployment or claim that per-user quotas
already exist. MongoDB and durable job enforcement remain later phases.

## Current Enforced Workload Bounds

| Workload | Bound | Implementation |
| --- | --- | --- |
| Snapshot downloads | 5,000 attempted files; 200 MiB aggregate; 1 MiB per file | `services/github.service.ts` |
| Snapshot deadline / parallel downloads | 120 seconds / eight downloads | `services/github.service.ts` |
| GitHub JSON response | 16 MiB | `services/github.service.ts` |
| Architecture execution | Two active jobs; eight queued jobs; 20-second hard worker deadline | `services/architecture-jobs.ts` |
| Architecture worker heap | 256 MiB per worker | `services/architecture-jobs.ts` |
| Graph cache | 16 jobs; 48 MiB aggregate; 10-minute expiry | `services/architecture-jobs.ts` |
| Local snapshots | Eligible for cleanup after one hour since analysis-record modification | `services/analysis.service.ts` |

Snapshot limits can produce partial results; partial is not synonymous with
failure or a complete scan. Architecture parsing has its own additional budgets.
These per-operation bounds are not global ingestion concurrency or HTTP rate limits.

## Initial Pilot Quota Design

Proposed defaults to validate against representative workloads before launch:

- Authenticated, invited pilot workspaces only; public anonymous access stays a
  local demo until ingress abuse controls are implemented.
- Two active analyses and eight queued analyses per workspace; impose a separate
  deployment-wide worker budget based on measured memory and CPU.
- Ten new repository analyses per workspace per hour; compatible cached reads do
  not count as new analysis work.
- Thirty AI requests per workspace per hour and 100 per day, plus an administrator
  budget cap. Provider rate limits still apply; a supplied API key does not bypass them.
- Do not trust user-supplied forwarding headers as identity for a rate limiter.
- Enforcement, atomic accounting and durable quota state belong to Phases 2-3.

No current route enforces the workspace quotas above. Until then, a private
single-instance deployment needs ingress rate/concurrency controls and an access
allowlist. No unrestricted public launch is approved by this policy.

## Retention and Privacy

- Local cleanup runs at startup and hourly when enabled in the Node runtime;
  deletion is periodic, not guaranteed at exactly one hour.
- A persistent Docker volume survives restarts. Restart is not a deletion policy.
- LocalStorage chat history persists until the browser/user clears it. It is not
  an authenticated saved-history feature and is not automatically uploaded.
- Delete a session through the existing API to remove its local snapshots and
  associated process-local graph/index data. Persistent object deletion is Phase 3.
- Never log keys, source bodies, raw prompts, model output, or detected secrets in
  baseline telemetry. Offline reports contain fixture IDs and aggregate metrics only.
- AI features transmit context to Gemini only when requested. Phase 0 evaluation
  and container smoke tests do not call an AI provider and measure no model cost.

## Failure Categories

| Category | Current behavior / recovery |
| --- | --- |
| Invalid input or unsupported URL | Correct the public GitHub URL; do not auto-retry |
| Repository inaccessible | Verify public visibility and permissions before retry |
| Network or transient upstream failure | Show actionable guidance and a user-controlled retry |
| Provider quota/rate limit | Wait or review provider credentials/budget; no immediate retry loop |
| Expired snapshot | Start a new scan; never substitute another revision silently |
| Resource budget reached | Show partial completeness and skipped evidence |
| Unsupported language/relationship | State the limitation; do not interpret it as clean architecture |
| Worker timeout/failure | Offer bounded explicit retry; preserve the failure state |
| User cancellation | Preserve user-visible history; later durable jobs need explicit cancellation state |

These are policy categories, not a claim that the current HTTP API has a fully
versioned machine-readable error-code contract. That contract is part of Phase 3.

## Baseline Measurement Scope

`npm run evaluate` runs versioned, local synthetic repositories. It asserts:

- Relevant evidence paths appear in the first five retrieved chunks.
- Copied browser assets and dependency lockfiles are excluded from AI retrieval.
- Evidence paths and line ranges resolve into the fixture snapshot.
- Expected routes, cycles, unsupported imports and incomplete/language states match.

It records per-fixture architecture/retrieval duration and observed process RSS.
Memory numbers are observations, not production sizing guarantees or a sampled
peak. Compilation is excluded from analysis timing and compiler child-process
memory is excluded from RSS observations. Correctness checks are release gates;
timing is informational until representative workload thresholds are established.

The dataset is small and synthetic. Evidence-range validity is not AI citation
correctness or answer accuracy. No LLM is called: provider requests are zero,
while token usage, cost and answer accuracy are explicitly unmeasured. Real-provider
evaluation needs a separate approved dataset, credentials, budget and privacy review.
