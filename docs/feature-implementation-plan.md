# Reporbit Feature Implementation Plan

Status: proposed implementation roadmap. The phases below are not implemented
unless their checklist and acceptance gate have been completed and recorded.

## 1. Product Direction

Evolve Reporbit from a one-time public-repository explainer into a codebase
intelligence platform developers use throughout a project's life.

The first major product workflow is:

```text
Connect repository
  -> analyze a pinned commit
  -> save and inspect the results
  -> compare a pull request's base and head
  -> detect new architecture violations
  -> publish an evidence-backed GitHub review
```

Do not build every feature at once. Complete and verify one phase before moving
to its dependent phase. Preserve the current public-repository experience while
introducing the persistent platform.

## 2. Fixed Decisions and Open Decisions

### Fixed Decisions

- **MongoDB is the application database. PostgreSQL is not part of this plan.**
- Keep Next.js, React, TypeScript, the current components, and Lucide icons.
- Preserve the existing monochrome visual direction and reusable UI components.
- Extend the existing snapshot ingestion, retrieval, architecture engine, and
  PR-impact implementation instead of building competing analyzers.
- Store metadata in MongoDB; keep large snapshots and graph/report artifacts in
  object storage. Do not embed an entire repository or growing findings array
  inside one analysis document.
- Expensive work runs in background workers, outside frontend request lifetimes.
- Repository code and repository instructions are untrusted. Never install or
  execute an analyzed project's dependencies, scripts, or configuration code.
- Evidence-backed findings and explicit limitations take priority over invented
  scores, unsupported security claims, or generic AI reviews.

### Proposed Defaults to Confirm Before Implementation

| Area | Proposed direction | Decision point |
| --- | --- | --- |
| MongoDB access | Official Node.js driver, typed repositories, runtime validation | Phase 1 |
| MongoDB hosting | Local replica set for development; managed deployment for production | Phase 1 |
| Authentication | Maintained Next.js-compatible authentication library; GitHub sign-in | Phase 2 |
| Jobs | MongoDB-backed leased queue behind a queue interface; no Redis required initially | Phase 3 |
| Snapshot storage | S3-compatible object storage; local adapter for development | Phase 3 |
| Deployment | Next.js Node service plus a separate worker service; Docker initially | Phase 3 |
| Repository access | GitHub App for repository installations, separate from user sign-in | Phase 7 |
| Security engine | Select one maintained scanner after a license/resource/coverage spike | Phase 9 |

These are architectural proposals, not dependencies already installed or external
services already provisioned. Record approved choices before adding integrations.

## 3. Existing Foundation

The repository already contains:

- Public GitHub ingestion pinned to a commit, source manifests, and download limits.
- Stack/language detection, source browsing, and repository-health checks.
- Grounded AI summaries, chat, README generation, and basic PDF export.
- A reusable TS/JS architecture engine, dependency maps, cycles, and supported
  Next.js/NestJS relationships.
- A local bounded architecture worker and manual PR-impact overlay.
- Retrieval filters for lockfiles, generated output, and copied browser assets.
- Unit/integration tests, mocked browser flows, and a CI workflow.
- Preliminary Docker/Compose assets and [deployment documentation](deployment.md).

Important limitations:

- Analyses use local files and process-local caches; browser history uses localStorage.
- There is no MongoDB persistence, durable multi-instance queue, or workspace authorization.
- Existing architecture endpoints intentionally reject unsupported Vercel deployment.
- Language detection does not imply deep architecture support for every detected language.
- Health checks are static repository signals, not executed tests or a security audit.
- Deployment assets are not proof of production readiness. Resolve the current
  dependency advisories and perform a container smoke test before public launch.

## 4. Target Architecture

```text
Browser
  -> Next.js authenticated API
       -> authorization and quotas
       -> MongoDB metadata + durable job records
       -> object storage references

Worker service
  -> atomically claim a leased job
  -> obtain authorized GitHub access
  -> download/retrieve a pinned snapshot
  -> run bounded trusted analyzers in isolation
  -> write artifacts to object storage
  -> publish metadata, findings, and job state to MongoDB

GitHub App webhooks
  -> verify signature and deduplicate delivery
  -> enqueue commit/PR analysis
  -> comparison and architecture-policy evaluation
  -> GitHub check publication
```

Start with polling job status. Add server-sent progress notifications only when
they improve the experience; they must not become the durable source of job state.

### MongoDB Collections

| Collection | Responsibility |
| --- | --- |
| `users` | Identity and account preferences; no raw provider secrets |
| `workspaces` | Workspace identity, configuration, retention policy |
| `memberships` | User/workspace relationship, role, membership status |
| `repositories` | Workspace-scoped GitHub repository identity and access metadata |
| `githubInstallations` | GitHub App installation identity, selected repositories, access state |
| `analyses` | Commit, analyzer/config versions, status, metrics, artifact references |
| `jobs` | Task, attempts, scheduling, lease, cancellation, progress, error code |
| `findings` | Individual evidence-backed findings, fingerprints, lifecycle |
| `comparisons` | Base/head analyses, change summary, artifact references |
| `ruleSets` | Versioned workspace defaults and repository policy configuration |
| `webhookDeliveries` | Deduplicated GitHub event receipt and processing state |
| `annotations` | Team comments anchored to a revision, file, line, or finding |
| `auditEvents` | Access/configuration/publication events without source or secrets |
| `evaluationRuns` | Versioned evaluation results, latency, cost, quality metrics |

### Persistence Rules

- Every repository-owned record includes `workspaceId` and `repositoryId`.
- Enforce workspace authorization in database queries, object access, cache keys,
  worker claims, and publication. An unguessable ID is not authorization.
- Define unique indexes for memberships and repository identity within a workspace.
- Analysis deduplication includes workspace, repository, commit SHA, analysis kind,
  analyzer version, configuration fingerprint, and relevant model/prompt version.
- Index history by workspace/repository/creation time, jobs by state/scheduling,
  and findings by analysis/rule/fingerprint. Add indexes from actual query needs.
- Version documents and artifacts. Provide explicit migration/backfill scripts
  with dry-run, idempotency, and rollback/recovery instructions.
- Use transactions where multi-document consistency requires them. Use an outbox
  or reconciled state machine across MongoDB, object storage, and GitHub; those
  external writes cannot share a MongoDB transaction.
- Expiration is asynchronous. Use explicit expiry checks and a cleanup job for
  artifacts; a database TTL index alone cannot delete object-storage files.

## 5. Phase Tracker

| Phase | Deliverable | Depends on | Status |
| --- | --- | --- | --- |
| 0 | Secure baseline and evaluation fixtures | None | Complete (documented limits) |
| 1 | MongoDB connection, models, indexes, migrations | 0 | Complete |
| 2 | Authentication and workspace authorization | 1 | Not started |
| 3 | Durable jobs, artifact storage, separate workers | 1, 2 | Not started |
| 4 | Saved analyses and history | 3 | Not started |
| 5 | Commit and pull-request comparisons | 4 | Not started |
| 6 | Architecture rules and drift detection | 5 | Not started |
| 7 | GitHub App automation and private access | 2-6 | Not started |
| 8 | Symbol-aware navigation and retrieval | 4 | Not started |
| 9 | Security and dependency findings | 3-5 | Not started |
| 10 | Team review and collaboration | 2, 4-7 | Not started |
| 11 | Evaluation and operational dashboards | Instrumented throughout | Not started |
| 12 | Production pilot and release | Applicable preceding phases | Not started |

Phases 8 and 9 can be deferred until after the first PR-review pilot. Phase 10
must not delay the initial single-workspace workflow. Instrumentation starts
earlier; Phase 11 adds its dedicated dashboards and release-quality gates.

## Phase 0 - Secure and Reproducible Baseline

**Outcome:** a reliable starting point before adding persistence or private data.

- [x] Re-run lint, TypeScript, unit/integration tests, browser tests, and build.
- [x] Review current production dependency advisories; perform intentional,
  compatible upgrades and check the installed Next.js guides after upgrading.
- [x] Verify the existing container build and public-repository smoke flow.
- [x] Define workload limits, initial quotas, retention, and failure categories.
- [x] Create small versioned fixture repositories with known routes, dependencies,
  cycles, entry points, and deliberately unsupported cases.
- [x] Record baseline retrieval/citation quality, analysis duration, memory use,
  and AI usage without logging source content or credentials.

Implementation record: [Phase 0 verification](phase-0-verification.md),
[operating policy](phase-0-operating-policy.md), and
[offline evaluation results](baselines/phase-0-evaluation.json). Container build,
public ingestion, worker packaging and restart recovery passed. Production npm
audit reports zero advisories; 16 moderate development-tool findings remain
documented. AI answer accuracy is explicitly unmeasured; no model was called.
Phase 0 completion is not public-launch approval. Phase 1 is complete; see
`docs/phase-1-mongodb.md` for its setup, verification, and limitations.

**Acceptance gate:** clean verification baseline, reviewed dependency risk, a
documented smoke test, and reproducible fixtures. No claim of public readiness
while unresolved release-blocking security issues remain.

## Phase 1 - MongoDB Foundation

**Outcome:** durable, validated metadata storage without changing the current UI flow.

- [x] Confirm driver, runtime validation, hosting, and replica-set setup.
- [x] Add server-only pooled connection management and validated environment setup.
- [x] Add typed repositories for users, workspaces, memberships, repositories,
  analyses, jobs, and findings. Keep database access out of UI components.
- [x] Define schema versions, validation rules, unique/query indexes, and timestamps.
- [x] Implement index creation and idempotent migration/backfill commands.
- [x] Add local development startup instructions and isolated test databases.
- [x] Add readiness checks that fail safely when MongoDB is unavailable.

Suggested boundary: `lib/db/` for connection/schema support and repositories;
keep orchestration in `services/` and HTTP validation/authorization in route handlers.

**Tests:** connection reuse, invalid records, unique constraints, migration reruns,
database outages, and isolation between test runs.

**Acceptance gate:** restart the application and retrieve a persisted fixture
record; duplicates and invalid records are rejected. No credentials reach client bundles.

## Phase 2 - Authentication and Workspace Isolation

**Outcome:** an authenticated user can access only authorized workspace resources.

- [ ] Integrate a maintained authentication library with secure server-side sessions.
- [ ] Implement GitHub sign-in; distinguish this from GitHub App installation permissions.
- [ ] Create a personal workspace and owner membership on first sign-in.
- [ ] Define owner/admin/member/viewer capabilities in one authorization layer.
- [ ] Authorize all analysis, file, report, finding, job, and download operations.
- [ ] Define whether anonymous public scans remain available; keep them separate
  from authenticated/private workspace storage and subject to strict quotas.
- [ ] Add CSRF/origin protections where appropriate, safe logout, and session expiry.
- [ ] Add workspace selection and account states without a dashboard redesign.

**Tests:** guessed IDs, cross-workspace access, revoked memberships, expired sessions,
unauthorized downloads, and privilege escalation attempts.

**Acceptance gate:** two users in separate workspaces cannot access each other's
records or artifacts, including by direct API calls.

## Phase 3 - Durable Jobs, Storage, and Workers

**Outcome:** an analysis survives web-process restarts and can run on another worker.

- [ ] Define storage and queue interfaces with local and production adapters.
- [ ] Implement MongoDB job claiming atomically with leases, heartbeats, attempt
  limits, backoff, and dead-letter/manual-retry states.
- [ ] Use claim tokens/fencing to prevent a stale worker from publishing results
  after another worker has reclaimed its job.
- [ ] Define states: queued, running, succeeded, partially succeeded, failed,
  cancelled. Separate retryable failures from permanent input/access failures.
- [ ] Make enqueueing and publication idempotent; do not promise exactly-once execution.
- [ ] Add per-workspace quotas, global concurrency limits, cancellation, and deadlines.
- [ ] Move ingestion and analysis into a separate trusted worker entry point.
- [ ] Store snapshots/large artifacts under scoped immutable storage keys; validate
  manifests and hashes when workers materialize them in isolated temporary directories.
- [ ] Publish artifacts and metadata with recoverable intermediate states; reconcile
  orphaned objects, expired leases, and incomplete uploads.
- [ ] Add authenticated job status endpoints and UI recovery after refresh.
- [ ] Instrument queue delay, job duration, failure codes, and worker resource use.

Keep the current synchronous endpoints behind an explicit compatibility boundary
until the new flow passes regression tests. Never silently mix local `/tmp` state
with durable job records as if they were shared between instances.

**Tests:** kill a worker mid-job, restart the web server, expire a lease, submit
duplicate work, cancel queued/running jobs, and interrupt an artifact upload.

**Acceptance gate:** a replacement worker resumes/retries safely; no stale worker
can overwrite the accepted result; the UI recovers progress after refresh.

## Phase 4 - Saved Analyses and History

**Outcome:** users revisit analyses and source evidence by exact commit.

- [ ] Persist analysis metadata, health checks, findings, and artifact references.
- [ ] Add repository history, status filters, pagination, and analysis detail URLs.
- [ ] Reuse compatible successful analyses; distinguish rescan from forced regeneration.
- [ ] Keep source links and AI citations anchored to the recorded revision.
- [ ] Persist AI reports and, if enabled, conversations under explicit retention policy.
- [ ] Define migration/opt-in behavior for existing browser-only history; never
  automatically upload local chats without an explicit user action.
- [ ] Add authorized deletion, expiry states, artifact cleanup, and audit events.
- [ ] Include prompt/model versions and analysis completeness in report metadata.

**Tests:** refresh/restart recovery, pagination, stale caches, authorization,
expired snapshots, deletion, and incompatible analyzer versions.

**Acceptance gate:** revisit an analysis after restart and inspect the same pinned
source/citations; deletion removes or schedules removal of every associated artifact.

## Phase 5 - Commit and PR Comparison

**Outcome:** explain what changed and its potential architectural impact.

- [ ] Extend the existing PR-impact engine and recorded snapshot format.
- [ ] Resolve and analyze explicit base/head SHAs; clearly state the comparison
  strategy and do not compare a PR against an unrelated current default branch.
- [ ] Compare added/removed/modified/renamed files, dependencies, routes, graph
  edges, cycle groups, and findings using stable identities/fingerprints.
- [ ] Separate direct changes from statically inferred downstream impact.
- [ ] Explain partial/incompatible analyses instead of inventing precise deltas.
- [ ] Persist comparison results and add side-by-side evidence navigation.
- [ ] Add a concise change summary grounded in verified comparison facts.

**Tests:** renames, deleted files, moving branches, incompatible engine versions,
partial graphs, repeated comparisons, and baseline mismatch.

**Acceptance gate:** a hand-verified fixture PR produces the expected changes,
new/resolved findings, and potential impact with correct revision links.

## Phase 6 - Architecture Rules and Drift Detection

**Outcome:** enforce explicit dependency boundaries and highlight new violations.

- [ ] Define a versioned, runtime-validated data-only rule configuration.
- [ ] Start with import-boundary rules; add cycle or complexity policies only
  after deterministic behavior and clear evidence are established.
- [ ] Support workspace defaults and reviewed repository overrides with documented precedence.
- [ ] Evaluate verified edges, attaching rule ID, severity, source line, target,
  confidence/completeness, and remediation guidance to each finding.
- [ ] Fingerprint findings so pre-existing violations are not reported as new.
- [ ] Add rule preview, violations view, and comparison drift summary.
- [ ] Default PR checks to advisory; enable blocking behavior only through explicit policy.
- [ ] Parse configuration as bounded data. Never load executable repository config.

Example proposed `.reporbit.yml` contract:

```yaml
version: 1
rules:
  - id: no-ui-database-imports
    name: Keep database access out of UI
    from: "components/**"
    disallow: "services/database/**"
    severity: warning
```

**Tests:** glob matching, malformed/oversized config, type-only imports, aliases,
missing source, policy changes, finding identity, and partial-analysis behavior.

**Acceptance gate:** a fixture change triggers precisely the expected rule finding;
fixing the import resolves it. Unsupported relationships are not silently treated as passes.

## Phase 7 - GitHub App Automation and Private Repositories

**Outcome:** automatically review authorized PRs without leaking repository data.

- [ ] Register a GitHub App for the approved deployment and request minimum permissions.
- [ ] Implement installation, selected-repository synchronization, suspension,
  permission changes, and uninstall/revocation handling.
- [ ] Store installation identifiers and use short-lived installation tokens;
  keep signing keys in secret storage, not MongoDB documents or browser storage.
- [ ] Verify webhook signatures over the raw body and deduplicate delivery IDs.
- [ ] Enqueue work quickly, reconcile events, and cancel/supersede obsolete PR jobs.
- [ ] Run base/head analysis, comparisons, and architecture policies as durable jobs.
- [ ] Publish one updatable GitHub check with evidence links and completeness state;
  avoid a new comment for every retry or push.
- [ ] Before publishing, recheck installation access, workspace authorization,
  and the current PR head SHA. Never publish a stale result as current.
- [ ] Add private-repository access only after the isolation gate passes. Workspace
  membership alone must not grant broader access than GitHub permits.
- [ ] Make automated AI review opt-in, with provider disclosure, budget limits,
  source-handling policy, and repository-content prompt-injection protections.

**Tests:** invalid signatures, duplicate/out-of-order deliveries, force pushes,
revoked installations, cross-workspace repositories, fork PRs, rate limits, and stale publication.

**Acceptance gate:** a sandbox repository PR receives one correct check; updating
the PR updates that check; revocation prevents further reads and publication.

## Phase 8 - Symbol-Aware Navigation and Retrieval

**Outcome:** move from file-level explanations toward verified symbol-level exploration.

- [ ] Extend the existing TS/JS engine with stable symbol definitions and references.
- [ ] Add bounded symbol search, definition/reference navigation, and source excerpts.
- [ ] Expand verified call-path support incrementally; distinguish resolved calls,
  inferred relationships, dynamic dispatch, and unsupported patterns.
- [ ] Rank retrieved evidence using the selected symbol and verified neighbors.
- [ ] Preserve file/line/revision citations and return explicit insufficient-evidence answers.
- [ ] Measure retrieval changes against Phase 0 fixtures before adding embeddings.
- [ ] Add embeddings/vector search only if evaluation proves a benefit, with a
  separate approved provider, cost/privacy plan, and workspace isolation.

**Tests:** aliases, reexports, same-named symbols, inheritance, dynamic imports,
unsupported calls, truncated snapshots, and citation resolution.

**Acceptance gate:** representative questions navigate to verified definitions
and paths; the UI never presents inferred static paths as observed runtime traces.

## Phase 9 - Security and Dependency Findings

**Outcome:** actionable scanner findings, not an AI-generated security score.

- [ ] Evaluate one established scanner's license, maintenance, offline behavior,
  supported languages, output schema, and resource requirements.
- [ ] Run trusted scanner binaries in disposable, bounded isolation with no host
  credentials and no network access unless explicitly required and reviewed.
- [ ] Never enable repository-supplied plugins, scripts, or executable configuration.
- [ ] Add dependency-advisory analysis for supported manifests/lockfiles through
  a dedicated pipeline. AI retrieval filtering must not prevent scanner access.
- [ ] Normalize engine/version, rule/advisory ID, severity, location, evidence,
  confidence, remediation, and finding fingerprint.
- [ ] Support new/existing/resolved comparison, reviewed suppressions, expiry,
  and documented false-positive handling.
- [ ] Redact detected secret values everywhere, including logs, AI context,
  exports, annotations, notifications, and GitHub check output.
- [ ] Keep scanner completeness/failure separate from a clean scan result.

**Tests:** known vulnerable/safe fixtures, scanner failures/timeouts, malicious
configuration, secret redaction, changed advisories, and suppression scope.

**Acceptance gate:** detect expected fixture issues without executing repository
code or disclosing a secret; failed/partial scans cannot produce a clean security claim.

## Phase 10 - Team Review and Collaboration

**Outcome:** teams can discuss and track evidence within authorized workspaces.

- [ ] Add invitations, expiry, member management, and explicit role capabilities.
- [ ] Add annotations on revision/file/line and finding anchors, including stale-anchor states.
- [ ] Support finding ownership, acknowledgement, resolution, and audit history.
- [ ] Start with in-app notifications; external email/Slack delivery is a separate opt-in.
- [ ] Define conflict handling, sanitization, abuse limits, deletion, and export permissions.
- [ ] Add workspace-level retention and AI/provider settings with administrative controls.

**Tests:** expired/reused invitations, removed members, concurrent edits, forbidden
state changes, annotation injection, and notification data leakage.

**Acceptance gate:** two authorized members review the same analysis while an
outsider and a removed member cannot read it or receive its notifications.

## Phase 11 - Evaluation and Operational Dashboards

**Outcome:** demonstrate measurable accuracy, reliability, and operating cost.

- [ ] Version evaluation datasets, reference answers/evidence, prompts, models,
  analyzer versions, and scoring criteria.
- [ ] Measure retrieval recall, citation validity, supported-claim accuracy,
  insufficient-evidence behavior, and prompt-injection resistance.
- [ ] Track analysis/queue latency distributions, worker failures/retries,
  timeouts, cache reuse, and storage growth.
- [ ] Track actual provider usage where available; label estimated cost as estimated.
- [ ] Add operational and evaluation dashboards with workspace/admin authorization.
- [ ] Define regression budgets and release thresholds from measured baselines.
- [ ] Redact secrets and source text from telemetry; do not retain raw prompts by default.
- [ ] Keep mock CI tests distinct from opt-in real-provider evaluation runs.

**Acceptance gate:** compare two versions on the same fixtures and identify
quality/cost/latency regressions reproducibly. Dashboards must not expose private source.

## Phase 12 - Production Pilot and Release

**Outcome:** a small, monitored deployment with tested recovery and honest limits.

- [ ] Confirm hosting, secret management, MongoDB backup/restore, object lifecycle,
  queue capacity, TLS, ingress restrictions, and workspace quotas.
- [ ] Build and smoke-test production images and separate web/worker services.
- [ ] Load-test representative repositories and concurrent PR events.
- [ ] Exercise worker/database/storage outages, cancellation, deletion, and restoration.
- [ ] Verify audit results, authorization, private-data handling, and webhook controls.
- [ ] Review privacy/terms and product copy against actual retention and provider behavior.
- [ ] Add runbooks, alert thresholds, rollback procedure, and a limited pilot cohort.
- [ ] Publish supported languages/frameworks, analysis limits, and known blind spots.

**Acceptance gate:** an approved pilot workspace completes the end-to-end PR workflow,
operators can recover from documented failures, and no release-blocking issues remain.
Publishing or provisioning external services requires a separate explicit action.

## 6. Definition of Done for Every Phase

- [ ] Scope and architectural decisions are recorded before implementation.
- [ ] Schema/index/API changes are versioned and backward compatibility is addressed.
- [ ] Happy, empty, loading, error, expiry, cancellation, and authorization states are covered.
- [ ] Unit/integration tests and relevant mocked browser tests pass.
- [ ] TypeScript, lint, and production build pass; dependency risks are reviewed.
- [ ] Any real-provider, container, migration, or deployment checks are recorded
  separately from mocked tests. Unrun checks are explicitly marked unverified.
- [ ] A reproducible demo proves the acceptance gate.
- [ ] Documentation, environment variables, retention, and recovery steps are updated.
- [ ] User changes are preserved; unrelated refactors and unapproved deployments are excluded.

## 7. How We Will Work From This Plan

1. Start with **Phase 0**; it establishes the baseline for the MongoDB work.
2. At the start of a phase, re-read current code and create a small checklist of
   concrete changes. Do not assume this roadmap still describes every file exactly.
3. Implement small vertical slices: model/repository, service, API, UI, and tests.
4. Run the phase's acceptance checks and record results below.
5. Mark the phase complete only after its gate passes. Record blocked decisions
   or unverified checks instead of checking them off.
6. Review the next phase's dependencies before proceeding.

### Phase Completion Record Template

```text
Phase:
Status: not started / in progress / awaiting decision / complete
Decisions approved:
Changes delivered:
Tests and acceptance checks executed:
Checks not executed:
Known limitations and release blockers:
Migration / rollback instructions:
Next phase:
```

### First Working Session

**Task:** Phase 0 - secure baseline and reproducible fixtures.

Begin by re-running the verification commands in `docs/deployment.md`, reviewing
the current production dependency advisories, confirming the deployment target,
and recording which checks pass. Do not add MongoDB features until the baseline
and required provider choices have been reviewed.

### Current Checkpoint

Phases 0 and 1 are complete. Phase 1 verification is recorded in
`docs/phase-1-mongodb.md`. Next: Phase 2, authentication and workspace isolation,
only when requested. Do not treat workspace-scoped metadata reads as authorization
or the metadata foundation as completed analysis-history persistence.
