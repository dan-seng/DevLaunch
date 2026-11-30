# Milestone 1b: TS/JS dependency engine

Implemented 2026-10-28. The engine is independent of React and Next.js and is not yet wired into request handlers or UI.

## Files and decisions

- `lib/architecture/types.ts`: graph, source evidence, import finding, diagnostic, and limit contracts.
- `lib/architecture/snapshot.ts`: manifest-only reads with path containment, byte bounds, UTF-8 decoding, and Git blob verification; source/config text enters a virtual filesystem.
- `lib/architecture/budget.ts`: configurable resource limits and cooperative deadline.
- `lib/architecture/parser.ts`: TypeScript AST import/reexport extraction; syntactic diagnostics with locations; conservative handling of computed imports and shadowed require; no typechecking or execution.
- `lib/architecture/resolver.ts`: nearest config, inherited options, aliases, module modes, and package imports through TypeScript resolution using snapshot-only callbacks. Missing configs and unknown workspace/package relationships are explicit findings, never guessed edges.
- `lib/architecture/graph-builder.ts`: `analyzeSnapshot(root, snapshot, limits)`, stable IDs, evidence-backed edges, unresolved/external findings, completeness, and input fingerprint incorporating compiler/analyzer versions and limits.
- `lib/architecture/cycles.ts`: iterative strongly connected components; avoids recursion and exponential cycle enumeration. Type-only edges remain distinguishable.
- `tests/architecture.test.cjs` and `tests/fixtures/architecture/*.json`: hand-checked examples, adversarial inputs, bounds, and actual DevLaunch import spot-check. JSON fixtures stay outside application compilation.
- `tests/tsconfig.json` and `scripts/test.cjs`: compile and run both snapshot and engine test suites.
- `package.json` and `package-lock.json`: move the already installed TypeScript compiler to runtime dependencies. No package version changes or new installation.
- `README.md`: public capabilities, limits, and integration caveats.

## Validation

- `npm test`: passed all 32 tests (9 snapshot tests plus 23 engine tests). Exact edge/path/type/line expectations for TS/JS fixtures; DevLaunch source spot-check; configuration isolation, module conventions, syntax errors, integrity, and resource limits. Iterative cycle traversal additionally exercised on a 12,000-node chain/cycle.
- `tsc --noEmit --incremental false`: passed.
- Targeted ESLint for engine and changed test runner/tests: passed. Project-wide `npm run lint`: unchanged baseline of 9 existing errors and 12 warnings.
- `git diff --check`: passed.
- No live remote repository download, AI request, browser smoke test, or production build is needed for this isolated engine milestone. Tests use the real compiler against locally materialized snapshots.

## Limitations and next step

File imports describe source dependencies, not runtime call relationships. Workspace linking, framework routes/services, arbitrary loaders, and non-TS/JS targets are not inferred. File-local require shadowing is deliberately conservative. Config selection uses the nearest tsconfig/jsconfig; project references are reported rather than simulated as builds. Parse-damaged files keep their nodes but emit no outgoing edges.

Resource checks are cooperative and cannot preempt synchronous compiler parsing. The next server integration must wrap work in bounded workers with a hard deadline, scope graph storage to analysis/revision, and handle partial results separately from complete caches. Then expose graph status/data and connect the grouped Architecture Map to the explorer. No parser work was added to the current import request path.

Existing temporary-storage durability, global chat index, explorer depth filtering, and pre-existing UI lint issues are unchanged. DevLaunch branding remains unchanged.


## Follow-on integration completed

`services/architecture-jobs.ts` runs trusted compiled workers with a bounded
queue, cancellation, resource limits, hard timeout, result-size ceiling, and
memory/TTL cache keyed by snapshot + analyzer/compiler versions. The dynamic
`/api/v1/analysis/[id]/architecture` route validates snapshot identity/revision
and reports idle, queued, running, ready, partial, or failed states. Legacy and
expired snapshots return actionable responses. Serverless deployments return
503 because no shared snapshot/job store is configured; this follows the audit's
hosting finding rather than returning unreliable cross-instance state.

`components/architecture-view.tsx`, `components/architecture/map-canvas.tsx`,
`components/architecture/node-inspector.tsx`, `lib/architecture/projection.ts`,
and `hooks/use-architecture.ts` connect the graph to dashboard navigation. Folder
expansion, search, pagination, filters, cycle selection, aggregated connections,
file inspection, and revision-checked explorer handoff are included. Dagre and
React Flow are compatible with the project's React 19 version. Server output
tracing includes the compiled worker and compiler files. The original visual
system and both themes are reused.

Build the worker with `npm run worker:build`, automatically run for `npm run dev`
and `npm run build`. `tests/architecture-jobs.test.cjs` covers the real compiled
worker, queue/cache behavior, cancellation, timeout, and graph projection.

## Final route and deployment behavior

The architecture route runs on Node with `maxDuration = 30`. It requires the
caller to include the snapshot revision and returns `no-store` responses. A local
Node server can run the compiled worker and its bounded queue. This repo has no
shared object store or job database, so requests with `VERCEL` set return HTTP
503 until a durable hosted integration is added. The UI shows the returned error
and preserves scan/rebuild recovery actions. Build output explicitly traces the
small compiled worker entry graph and TypeScript runtime entry rather than a
wide project-root glob.
