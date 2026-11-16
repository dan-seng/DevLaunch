# Phase 0 Verification Record

Status: complete for the Phase 0 local/Docker baseline, with the limits below.
Scope: Phase 0 only. No MongoDB, authentication, durable queue, private repository
access, or public deployment has been implemented as part of this phase.

## Dependency Review

The starting audit reported 30 advisories across all dependencies, including
two critical findings. Targeted changes, without `npm audit fix --force`:

| Dependency | Verified version / action |
| --- | --- |
| Next.js and matching ESLint config | 16.4.3, upgraded together from 16.2.9 |
| Tailwind compiler and PostCSS plugin | 4.3.3, compatible v4 updates |
| DOMPurify, through jsPDF | 3.4.17 |
| PostCSS | 8.5.23 through Next.js; 8.5.32 through Tailwind |
| nanoid / source-map-js | 3.3.20 / 1.2.2 |
| protobufjs | 7.6.6 |
| postcss-selector-parser | Scoped 6.1.5 override for Typography's pinned 6.0.10 |

The selector-parser change remains in major version 6, is scoped to Typography,
and was checked through lint, application tests and production compilation.
Installed Next.js upgrade/route-handler guides were reviewed before and after
the framework upgrade. No framework codemod or API rewrite was needed.

Verification against npm's registry during this phase:

- `npm audit --omit=dev`: **0 vulnerabilities**.
- `npm audit --audit-level=high`: **passes**; no high or critical findings anywhere.
- Full tree: **16 moderate development-only findings** from the minimatch/lint
  dependency chain. These are not resolved or hidden by the production-only audit.

### Remaining Development Risk

The affected lint packages use older minimatch APIs. The advisory requires
minimatch 11.0.1 or newer, while forcing that major API globally can break older
function-style consumers. The automated suggested ESLint downgrades are not a
compatible fix for this project. No blanket major override or downgrade was applied.

Current exposure: the lint toolchain runs on this application's trusted project
files; it is not used to execute or lint downloaded repositories. `temp/` and
generated outputs are excluded. The production image prunes development tooling.
CI is restricted to read-only repository permissions and does not persist checkout
credentials or provide AI keys to tests. Third-party PR code still requires normal
CI trust review; this is not a sandbox for arbitrary contributor scripts.

Disposition: documented, non-production moderate risk, not an unrestricted public
launch approval. Recheck compatible upstream updates at the next dependency review
and before release. CI gates high/critical findings in the full tree and production
high/critical findings separately. No audit exclusions or advisory suppression added.

## Verification Results

| Check | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npx tsc --noEmit` | Pass |
| `npm test` | 56 unit/integration tests pass |
| `npm run test:e2e` | Four mocked Chromium flows pass on patched dependencies |
| `npm run evaluate` | Three versioned fixtures, four retrieval queries pass |
| Docker production build | Pass using final patched lockfile; development dependencies pruned |
| Public-repository container smoke | Pass: pinned ingestion, source read and packaged worker |
| Container restart recovery | Pass: same analysis ID, commit and source recovered after restart |
| Runtime packaging/security checks | UID 1000; worker present; no `.env` files or Gemini key |

The browser suite covers analysis and score details, the chat typing reveal and
stable composer, README download, network retry, quota recovery preserving valid
content, and expired-chat-session recovery. API responses are mocked; this does
not exercise live Gemini output.

## Offline Evaluation

See [versioned fixtures](../tests/fixtures/evaluation/v1) and
[recorded baseline](baselines/phase-0-evaluation.json).

- Fixture expectations cover Next.js routes, a dependency cycle, unsupported
  imports, incomplete snapshots, and unsupported Python architecture analysis.
- All four queries retrieve every expected relevant source path in the top five.
- All returned evidence paths and line ranges resolve correctly.
- Architecture latency, retrieval latency, and observed process RSS are recorded
  per the measurement scope in [operating policy](phase-0-operating-policy.md).
- No real model is called. AI answer accuracy, token usage, and monetary cost are
  unmeasured, not inferred from the deterministic source-evidence checks.

Reproduce with:

```sh
npm run evaluate -- --output docs/baselines/phase-0-evaluation.json
```

Recorded timings are machine/load-dependent observations, not performance SLAs.
The fixtures are not representative of every language or large production repository.

## Container Smoke Procedure

The smoke script only permits a local base URL and uses the public
`octocat/Hello-World` repository. It never requests an AI summary/chat/README.
Use a disposable container, not a user's existing snapshot volume.

```sh
docker build --tag reporbit:phase0 .
docker run --detach --name reporbit-phase0-check --memory=2g --cpus=2 \
  --publish 127.0.0.1:3102:3000 reporbit:phase0
npm run smoke:production -- --base-url http://127.0.0.1:3102 \
  --output docs/baselines/phase-0-container-smoke.json
docker restart reporbit-phase0-check
# Reuse the analysisId printed by the first run:
npm run smoke:production -- --base-url http://127.0.0.1:3102 \
  --analysis-id ANALYSIS_ID_FROM_FIRST_RUN \
  --output docs/baselines/phase-0-container-restart.json
# Remove only the disposable test container after verification.
docker stop reporbit-phase0-check
docker rm reporbit-phase0-check
```

The script verifies HTML startup, pinned ingestion, persisted metadata, source
reads, and a packaged architecture worker result. A text-only repository should
return unsupported architecture, not a fabricated graph of application code.
Restart recovery verifies the same container's writable layer, not a managed
object store or multi-instance architecture.

Executed results: [initial smoke](baselines/phase-0-container-smoke.json) and
[restart recovery](baselines/phase-0-container-restart.json). Both used the same
public repository commit. The final image was tagged `reporbit:phase0`; the
disposable test container was stopped and removed after verification. No user
volumes, database credentials, GitHub token or Gemini keys were attached.

## Known Limits and Next Phase

- Next.js builds emit dynamic-filesystem tracing warnings for runtime snapshot
  access. The Docker context excludes `.env*`, downloaded repositories and local
  credentials. These warnings remain a packaging concern for a future standalone
  or serverless deployment; do not interpret a passing build as optimal tracing.
- No OS/container-image vulnerability scan or production load test was performed.
- Pilot quota design and retention/failure policy are documented in
  [operating policy](phase-0-operating-policy.md); workspace quotas are not yet enforced.
- Production hosting/provider choices remain unprovisioned. No public rollout is approved.
- Phase 1 (MongoDB foundation) must be started separately after this phase is closed.

Rollback: restore the reviewed package manifest/lockfile pair for a previous
revision and run `npm ci`, then repeat verification. Do not roll back to vulnerable
versions for a public deployment. Phase 0 adds no database or data migration.

## Phase Completion Record

- Phase: 0 - secure and reproducible baseline.
- Status: complete within the documented local/Docker scope.
- Decisions: retain MongoDB for Phase 1; validate the current single-Node Docker
  implementation locally; no hosted provider was provisioned or deployment approved.
- Delivered: compatible security updates, versioned offline evaluation, reproducible
  smoke script, operating policy, restricted CI permissions, and recorded results.
- Unrun checks: real-model accuracy/cost evaluation, OS image vulnerability scan,
  production-scale load tests, managed persistence, and multi-instance recovery.
- Remaining risk: moderate development-only lint advisories and runtime filesystem
  tracing warnings; public hosting still needs access/rate controls and policy review.
- Next phase: Phase 1 - MongoDB foundation, to be started separately.
