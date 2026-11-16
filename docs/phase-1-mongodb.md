# Phase 1: MongoDB Foundation

Status: complete. Verified locally on 2026-11-01 using Node 22.22.1 and MongoDB
7.0.45. This is not production deployment or public-launch approval.

## Boundary and Decisions

The official MongoDB Node driver and Zod provide server-only, pooled access and
runtime validation. Seven collections hold bounded metadata: users, workspaces,
memberships, repositories, analyses, jobs, and findings. All records have ObjectId
IDs, schema version 1, and server-generated creation/update timestamps. MongoDB
validators enforce required fields/types, enums, and key bounds; Zod additionally
validates URLs/email and trims names. Unique indexes enforce identities under races.

Local development uses a single-member MongoDB 7 replica set. This is not a
production topology: production needs authenticated TLS access, backups, and a
managed deployment selected before the production pilot. No cloud resources or
remote credentials are required for this phase.

MongoDB 8 was rejected by this host's Linux 7.0.0 kernel at startup because of
[SERVER-121912](https://jira.mongodb.org/browse/SERVER-121912). The local image
uses the supported 7.0 line rather than bypassing the kernel safety guard.
Reassess server/host compatibility before selecting the production version.

The existing temporary analysis store and UI are unchanged. No authentication,
private ingestion, queue execution, artifact storage, or automatic expiry is
implemented here. Workspace IDs scope metadata lookups but are not authorization;
Phase 2 must authorize callers before exposing these repositories through APIs.
MongoDB does not enforce foreign keys. Cross-record consistency belongs in the
authorized service layer. There are deliberately no public metadata CRUD routes.

## Local Startup

Use Node.js 22. A safe local configuration template is `.env.mongodb.example`.

```sh
docker compose -p devlaunch-db -f compose.mongo.yaml up -d
docker compose -p devlaunch-db -f compose.mongo.yaml wait mongo-init
export MONGODB_URI='mongodb://127.0.0.1:27018/?replicaSet=rs0&directConnection=true'
export MONGODB_DATABASE='reporbit_dev'
npm run db:migrate
npm run db:migrate -- --apply
npm run db:check
npm run dev
```

`wait mongo-init` completes when the one-shot initializer exits. It checks the
replica set idempotently and waits for a writable primary. Local port 27018 is
loopback-only. The unauthenticated development database must not be exposed to
untrusted hosts. `directConnection=true` lets host processes connect despite
the replica set advertising its Docker-internal hostname.

Export both variables for CLI commands; these commands do not auto-load Next's
`.env.local`. Next itself can read them from `.env.local`. Never prefix database
configuration with `NEXT_PUBLIC_`. Configuration is validated lazily so builds
and existing UI flows work without a database. Pool limit: 10 per web process;
selection/connect timeouts: 2 seconds; socket timeout: 5 seconds.

`GET /api/ready` returns 200 only after ping, migration marker, and required index
and validator checks succeed; otherwise 503 with a generic machine code and no credentials.
It is database readiness, not liveness or a claim that later phases are ready.

## Migration and Recovery

`db:migrate` defaults to a read-only preflight. `--apply` is explicit. Run only
one migrator, with application writers stopped and a verified backup first.
Preflight validates every existing document and checks uniqueness before writes.
It refuses unsupported schema versions, invalid business fields, and duplicates.
Backfill supplies missing version/timestamps (creation time from ObjectId) and
an empty analyses artifact-key list; it never assigns existing data to a workspace.
It does not import browser history or temporary analysis files.

Apply creates collections/indexes, installs strict error-mode BSON validators,
and records `001_foundation` only after success. Reruns preserve timestamps and
records. DDL is not transactional: interrupted runs may leave partial progress;
correct the cause and rerun. No automatic destructive rollback is provided.
Restore a backup into a separate database and verify it before switching config.
Expiry indexes are query indexes, not TTL deletion; artifact cleanup is later.

```sh
docker compose -p devlaunch-db -f compose.mongo.yaml stop
```

Stopping preserves the named development volume. Do not use `down -v` on a
database you need. No command in this phase deletes the development database.

## Verification

```sh
MONGODB_TEST_URI='mongodb://127.0.0.1:27018/?replicaSet=rs0&directConnection=true' npm run test:db
npm test
npm run lint
npx tsc --noEmit
npm run build
npm run smoke:db
```

Database tests require an explicit loopback test URI and generate fresh
`reporbit_test_<random>` databases. They never use `MONGODB_DATABASE` from your
shell as a deletion target. Only their own test databases are dropped in cleanup.
Tests use real MongoDB, not mocks; the normal offline test suite remains separate.
The HTTP smoke command needs a production build and exported configuration for
a migrated database; use the same `DEVLAUNCH_DIST_DIR` as the build when set.
It starts/stops fresh web processes to check 503 for missing configuration and
outages, then 200 across a process restart. It does not modify database records.
They exercise all record types, pool reuse, rejection/uniqueness, workspace scopes,
dry runs/backfill/reruns, independent processes reading persisted fixtures, outage
recovery, and database isolation. No source bodies or secrets enter test records.

Design references: [connection pools](https://www.mongodb.com/docs/drivers/node/current/connect/connection-options/connection-pools/)
and [schema validation updates](https://www.mongodb.com/docs/manual/core/schema-validation/update-schema-validation/).

## Completion Record

- Database suite: 12 subtests, 13 total including the parent test, all passed.
- Existing offline unit/integration suite and all four mocked browser tests passed.
- Lint, TypeScript, production build, and three-fixture/four-query evaluation passed.
- Production HTTP smoke passed: missing configuration 503, unavailable database
  503, and migrated readiness 200 from two fresh web processes.
- A persisted fixture was read by two independent application database processes.
- Production client static output contained no MongoDB URI/configuration markers.
- Production dependency audit: zero vulnerabilities. The pre-existing 16 moderate
  development dependency advisories remain; no force-upgrade was applied.
- The production build retains six existing dynamic-filesystem tracing warnings
  in analysis/GitHub services; they are outside this database phase.
- Local `reporbit_dev` foundation migration applied. Test databases cleaned up.
  Development MongoDB remains running on loopback port 27018; existing secrets
  and application environment files were not modified.
- GitHub Actions configuration includes database integration/build/HTTP checks;
  hosted CI itself was not executed from this workspace.
- No managed database, production backup/restore exercise, cloud deployment,
  authentication, job execution, or persisted analysis UI was implemented.

Next phase: authentication and workspace authorization (Phase 2).
