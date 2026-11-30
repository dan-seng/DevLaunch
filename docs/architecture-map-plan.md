# Architecture Map: milestone 0 audit

Audited 2026-10-28. This is an implementation proposal, not a claim that Architecture Map exists.

## Current architecture discovered

- `package.json`: Next.js 16.2.9, React 19.2.4, TypeScript, Tailwind 4, Motion, Gemini SDK. No Zustand, graph library, test runner, or test script. TypeScript is currently a development dependency.
- `app/page.tsx`: client-side landing → analyzing → dashboard state machine. Analysis, active view, and chat history persist through `hooks/use-local-storage.ts`. Dashboard views are state, not separate URL routes. Other page routes are `/privacy` and `/terms`.
- `app/api/v1/analyze/route.ts`: streams progress/result/error events as NDJSON while `services/analysis.service.ts` performs the entire ingestion and analysis in the request.
- `services/github.service.ts`: despite its name, `cloneRepository` uses GitHub metadata/tree APIs and sequential raw-file downloads, not Git. It fetches the default branch, without recording or pinning a commit. It returns only local paths. Metadata is fetched again by the analysis service.
- `services/file.service.ts`: walks downloaded files, excludes generated directories and selected assets, limits depth and individual file size, and counts lines. The file counter resets per directory, so it is not a global traversal bound.
- `services/analysis.service.ts`: detects frameworks/languages, calculates heuristic health scores, collects source text, builds the keyword index, writes `context.json` into the downloaded repository, and persists `.analysis.json`. `lib/analysis-types.ts` defines results and tree nodes; results lack repository identity, revision, completeness, and analyzer version.
- Storage is a process-local Map with disk fallback under `temp/analysis_*` or `/tmp/devlaunch/analysis_*` when `VERCEL` is set. There is no database or job queue. Pruning scans the local `temp` path and does not evict the Map; the serverless path and lifecycle need correction.
- Existing API routes: POST analyze; GET/DELETE analysis by ID; GET file; POST summary, chat, and README. Responses include the internal `repoPath`.
- `services/repositoryIndex.service.ts`: singleton keyword index, cleared and replaced on every scan. This is keyword retrieval, not embeddings. `services/ai.service.ts` sends selected source snippets to Gemini for chat; summary/README use metadata. Keys come from server environment or the client's `x-api-key` header.
- `components/dashboard.tsx`, `data/types.ts`, and `data/views.tsx`: seven existing views. `components/structure-view.tsx` implements path search and file selection locally, fetching source through the file API; it has no external selection interface yet.
- No application authentication, tenant authorization, CI workflow, or dedicated hosting configuration was found. `next.config.ts` is empty. Private repositories are not a supported end-to-end flow: metadata may use a server token, raw downloads do not.
- README claims about `simple-git`/shallow cloning and guaranteed cleanup do not match implementation.

Local Next.js Route Handlers and Deploying guides were read. Route handlers are uncached by default; graph caching must be explicit. Actual hosting plan/runtime limits remain unverified.

## Reuse plan

Reuse the downloaded source directory and existing analysis ID; never download a second copy for the graph. Preserve progress events, current API routes, all dashboard views, detection, health, and AI features. Reuse the file tree and explorer, adding a controlled file-selection handoff. Start with React state rather than introducing a new global store. Keep DevLaunch branding.

## Proposed changes and interfaces

### 1a: trustworthy source snapshots (first small mergeable change)

- `services/github.service.ts`: resolve the default branch to a commit SHA once; use that SHA for tree and source downloads. Return metadata, revision, downloaded-file manifest, and explicit skip/truncation warnings alongside existing paths. Reuse metadata instead of fetching it twice. Validate paths, reject unsupported tree modes, and enforce byte/file/time limits during downloads, not after buffering arbitrarily large responses.
- New `lib/repository-snapshot.ts`: shared snapshot types containing repository identity, commit SHA, manifest, completeness, and diagnostics. Keep disk paths server-side.
- `services/analysis.service.ts` and `lib/analysis-types.ts`: persist additive snapshot metadata; keep legacy saved analyses readable, but require a rescan before generating a revision-backed graph for them. Keep generated context outside repository source so a real `context.json` is never overwritten.
- New `lib/repository-path.ts` and changes to the file route: validate analysis IDs and resolve only manifest-listed paths inside the snapshot root, with proper path-segment/realpath containment rather than string-prefix comparison.
- Add a test command and mocked GitHub ingestion tests. Prove branch movement cannot mix revisions, metadata is reused, truncation/failures are visible, path escapes are rejected, and existing result fields remain compatible. Do not execute downloaded code.

### 1b: deterministic dependency engine

- New `lib/architecture/types.ts`, `parser.ts`, `resolver.ts`, `graph-builder.ts`, and `cycles.ts`. Public entry point: `analyzeSnapshot(snapshot, limits): ArchitectureGraph`.
- Use TypeScript Compiler API through a snapshot-only filesystem host. Resolve nearest applicable tsconfig/jsconfig, local extends, aliases, relative modules, and module conventions. Never fall back to the host project's node_modules or execute repository configuration. Missing package-based config and unsupported workspace resolution produce diagnostics.
- Extract imports, reexports, type-only imports, and literal dynamic imports/require calls where statically supported. Computed expressions remain unresolved. Only resolved snapshot files get internal edges; external, unresolved, and unsupported specifiers remain inspectable records with source locations.
- Stable IDs derive from repository identity, revision, normalized path, and edge evidence. Include schema/analyzer versions, warnings, partial status, counts, source locations, and cycle groups. Retain type-only distinctions so cycles are not represented as definite runtime failures.
- Bound source bytes, files, edges, traversal, diagnostics, and elapsed work. Use strongly connected components for cycle groups rather than enumerating exponentially many cycles.
- Move TypeScript to runtime dependencies when the deployed server imports its compiler API. Avoid any browser import of the compiler.
- New `tests/architecture/` fixtures: small TS/TSX app with aliases/barrels/cycles; JS/JSX/CommonJS app; nested-config workspace with local extends; malformed, unsupported-language, missing-config, and bounded/partial snapshots. Use hand-checked expected edges and line locations; test deterministic IDs and no host-filesystem escape. Fixture data must not enter the app's normal TypeScript compilation.

### 2: server integration and UI

- New `services/architecture.service.ts` and `app/api/v1/analysis/[id]/architecture/route.ts`: serve graph/status scoped to the existing analysis snapshot. Cache by repository identity, commit SHA, analyzer version, config fingerprint, and snapshot completeness/content fingerprint; a partial download must not poison a complete graph cache. Private support would additionally require tenant scoping.
- Keep graph payloads separate from localStorage-persisted analysis results. Status contract: pending/running/ready/partial/failed, with expired snapshots distinguished from empty/unsupported results.
- Run parsing in bounded background execution with deduplication and cancellation/time limits. Validate worker packaging locally before shipping. A process-local worker is not a durable serverless queue; hosted execution/storage design is a release gate, not an assumed capability.
- New `components/architecture-view.tsx` plus canvas, inspector, and toolbar under `components/architecture/`. Update dashboard/navigation and add a selected source path handoff to `StructureView`, scoped by analysis ID and revision.
- Validate React Flow/ELK compatibility before installation. Begin at folder level; expand on demand; support pan/zoom/fit, search/filter, incoming/outgoing dependencies, cycle highlighting, evidence links, keyboard access, and all failure states. Layout runs off the main thread and is memoized by graph/filter inputs.
- Add integration checks for graph-to-explorer selection, expired/partial snapshots, preserved existing flows, and a moderately sized fixture performance budget.

## Risks and tradeoffs

- Accuracy: current branch downloads can mix revisions; skipped files/tree truncation are silent. Deep files omitted by the explorer must be consistently represented or explicitly excluded in the graph.
- Privacy/security: no tenant boundary exists. The file route's string-prefix guard can accept sibling directories sharing a prefix. Analysis IDs are interpolated into disk paths without format validation. Harden these before expanding source access. Restrict imports to public repositories until authorization exists.
- Retrieval correctness: the singleton index mixes session lifecycles. Scope it per analysis and rebuild from that snapshot after restart; current file reads use the requested analysis root, so index contamination alone is not proof of direct cross-repository source disclosure.
- Source integrity: generated `context.json` overwrites a possible repository file, and `.analysis.json` shares its namespace with downloaded data. Separate artifacts from source as part of snapshot storage.
- Scale: sequential downloads, synchronous filesystem work, unbounded overall request duration, and process-local storage are poor foundations for larger repos. Existing 5,000-file/200 MiB checks do not bound response buffering and count text characters rather than actual bytes.
- Hosting: `/tmp` and process memory do not provide a proven cross-instance snapshot/job contract. Benchmark locally; inspect actual hosting configuration and choose durable storage/job execution before claiming hosted reliability. No production deployment is part of this milestone.
- Backward compatibility: add metadata rather than replacing result fields; legacy sessions retain existing views but cannot claim a verified revision. P1 framework mapping and AI graph explanations wait until P0 is reliable.

## Implementation order

1. Snapshot identity, source containment, completeness, and mocked ingestion tests.
2. Framework-independent engine and manually verified fixtures.
3. Snapshot-scoped graph execution/cache/API; fix index lifecycle and artifact cleanup alongside integration.
4. Grouped Architecture Map and explorer navigation; regression/performance checks and updated README.
5. Only after P0 acceptance: framework route/service intelligence, grounded AI explanations, and separately approved branding.

## Audit validation

- `tsc --noEmit --incremental false`: passed.
- `npm run lint`: failed with 10 existing errors and 12 warnings. Errors cover effect-driven state updates, explorer callback declaration/memoization, a `prefer-const` finding in summary view, and a CommonJS import in the GitHub service. Warnings include hook dependencies, unused variables, and an unoptimized image.
- No existing automated test suite was found. No GitHub downloads, AI requests, production build, or browser smoke tests were performed for this documentation-only audit.
- Only this proposal was added; application code is unchanged.
