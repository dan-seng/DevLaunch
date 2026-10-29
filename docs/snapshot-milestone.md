# Milestone 1a: repository snapshots

Implemented 2026-10-28.

## Changes

- `services/github.service.ts`: validated public-repository URLs; one metadata fetch; resolve default branch to commit SHA; pin tree/raw requests; preserve binary bytes; stream with byte, file-attempt and time bounds; report skipped entries and tree truncation; reject symlinks/submodules and unsafe paths; refuse session reuse. Removed the unused shell-based size estimator.
- `lib/repository-snapshot.ts`: serializable revision/manifest/completeness contract.
- `lib/repository-path.ts`: analysis ID validation and realpath containment checks.
- `lib/analysis-types.ts`: optional snapshot metadata for legacy compatibility.
- `services/analysis.service.ts`: consume returned metadata, persist snapshot, isolate source under `source/`, store generated context alongside source, report downloaded bytes, guard source reads, and delete/prune the whole session and in-memory entry. Keep legacy context lookup and tree-based file access. Local pruning uses the shared storage base; no persistent timer runs on Vercel.
- `app/api/v1/analysis/[id]/file/route.ts`: use manifest/tree allowlist plus containment; inaccessible paths return 404.
- `tests/snapshot.test.cjs`, `tests/tsconfig.json`, `scripts/test.cjs`, `package.json`: dependency-free Node tests with temporary TypeScript compilation.
- `eslint.config.mjs`: permit CommonJS imports specifically in the Node test scripts.
- `README.md`: correct cloning/storage claims and document snapshot capabilities and limits.

## Decisions

Keep all existing analysis fields and progress events; snapshot is additive. Source and generated artifacts have separate namespaces, preventing collisions with repository `context.json` and `.analysis.json`. Use the existing downloaded copy for subsequent analysis. No UI or branding changes, library installation, remote repository execution, or deployment.

## Verification

- `npm test`: 9 tests passed. Covers SHA pinning, single metadata fetch, binary preservation, partial/truncated input, unsafe paths and modes, bounded streaming/cancellation, attempt limits, URL/ID rejection, realpath/sibling escape, analysis integration/legacy reads/deletion, private-repo rejection, and a stalled-download deadline.
- `tsc --noEmit --incremental false`: passed.
- Targeted ESLint across changed source/config/test files: passed.
- Project-wide lint: existing UI/AI findings remain; see final milestone report for counts.
- `git diff --check`: passed.
- No live GitHub/AI calls, browser smoke test, or production build was performed. Mocked tests exercise the full server analysis pipeline.

## Remaining work

Dependency parsing and Architecture Map are next. Snapshot diagnostics are stored in API results but have no dedicated UI yet. The explorer still applies its existing depth/type filters independently of download completeness. Temporary storage remains non-durable and hosted worker/storage design is outstanding. The chat index is still process-global (file reads now enforce the requested snapshot), and existing app lint issues remain. Legacy sessions have no verified revision and require a rescan before graph generation. A byte limit bounds accumulated response data; the transport can deliver one chunk beyond that limit before cancellation. Metadata/tree JSON responses have separate 16 MiB bounds.
