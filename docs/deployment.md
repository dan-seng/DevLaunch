# Deployment Readiness

## Status

Deployment assets are prepared, not a completed or approved public deployment.
The Phase 0 Docker image was built and smoke-tested locally, including source
reads, architecture-worker packaging, non-root execution and restart recovery.
See [Phase 0 verification](phase-0-verification.md) for commands, recorded results
and limitations. This is not a production load test or public-launch approval.

Public-launch blockers:

- Recheck dependency security before deployment. Phase 0's production npm audit
  reports zero advisories after targeted upgrades; 16 moderate development-only
  lint-tool findings remain documented. No high/critical findings remain in the
  full audit at verification time. Do not use `npm audit fix --force` without
  reviewing API changes. CI gates production and full-tree high/critical risks.
- Confirm the hosting target and retention policy.
- Add TLS and ingress-level request/concurrency/rate limits before exposing the
  anonymous analysis and paid AI endpoints. The analysis ingestion limits and
  architecture queue do not provide a global per-user request limit.
- Review the privacy/terms text against the actual deployment, AI provider, and
  retention settings. A browser-supplied Gemini key passes through this server
  to Gemini; it is not browser-only during a request.

## Single Node Server / Docker

This option fits the existing `worker_threads` architecture. It deliberately
uses one application instance, not a load-balanced or serverless deployment.

1. Supply `GEMINI_API_KEY` and optionally `GITHUB_TOKEN` in the process environment
   or the ignored local `.env` file. Repository scans do not need Gemini.
2. Run `docker compose build`, then `docker compose up -d`.
3. Check `docker compose ps` and `docker compose logs --tail=100 reporbit`.
4. Open `http://localhost:3000`; scan a small public repository, open the
   Architecture Map and a source file, ask a grounded question, and download a
   README. Repeat after restarting the container to verify snapshot recovery.
5. Terminate TLS at a reverse proxy on the host. Port 3000 binds only to loopback
   by default. Do not expose a development server publicly.

The image builds the trusted architecture worker and workspace package, excludes
local secrets/repository downloads from its build context, and runs as a non-root
user. Compose provides a health check, an initial 2 GiB memory limit, two CPUs,
and a named snapshot volume. These resources are starting bounds, not measured
capacity guarantees. Build requires npm and Google Fonts network access.

`/app/temp` holds source snapshots and generated analysis records. Local cleanup
runs at startup and hourly for analyses older than one hour; this is periodic
cleanup, not a guarantee of deletion exactly one hour after a scan. With the
volume attached, restart does not itself erase snapshots. Jobs, graph caches,
and retrieval indexes remain process-local. Indexes/graphs rebuild on demand
while the snapshot is still available. Browser chat history remains local to
that browser, not a server-side user account.

Never mount confidential directories into the container. Repository source is
untrusted and must not be executed or installed. Restrict egress as appropriate
without disabling access to GitHub API/raw downloads and Gemini.

## Vercel / Multiple Instances

Not implemented. Architecture endpoints intentionally return 503 on Vercel.
Do not remove those guards to simulate support. This deployment requires:

- Shared snapshot/object storage and persistent analysis metadata.
- A durable job queue and separate bounded worker service.
- Shared job/result lookup, expiry, cancellation and cleanup.
- Tenant authorization before private repositories or saved accounts are added.
- Tests for function restarts, separate instances, expired objects and retries.

## Verification Commands

```sh
npm ci
npm run lint
npm test
npx playwright install --with-deps chromium
npm run test:e2e
npm run build
npm audit --omit=dev
```

Browser tests mock the analysis and AI HTTP responses, so they do not contact
GitHub/Gemini or consume AI quota. Their server uses port 3100 and `.next-e2e`
instead of the interactive dev server's output. To verify a production build
while a dev server is running, use `DEVLAUNCH_DIST_DIR=.next-verify npm run build`
and `DEVLAUNCH_DIST_DIR=.next-verify npm start -- --port 3101` consistently.

An existing Chromium can be selected with `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.
Browser download/cache placement can be set with `PLAYWRIGHT_BROWSERS_PATH`.
