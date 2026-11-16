# Reporbit

Deployment status, Docker instructions, release blockers, and verification commands:
[Deployment Readiness](docs/deployment.md).

The [feature roadmap](docs/feature-implementation-plan.md) is implemented one
phase at a time. [Phase 0 verification](docs/phase-0-verification.md) records the
patched dependencies, tests, Docker smoke results and remaining limitations.
Run `npm run evaluate` for the offline, versioned retrieval/architecture baseline.

[Phase 1 MongoDB setup](docs/phase-1-mongodb.md) covers local replica-set startup,
validated metadata, migrations, readiness, and isolated database tests. The current
analysis UI remains on its existing temporary store until the persistence phase. 

Run `npm test` for unit/integration tests and `npm run test:e2e` for mocked browser
flows after installing Chromium with `npx playwright install chromium`.

**Repository Intelligence** — Paste any public GitHub URL and get a full structural, technological, and AI-powered analysis in seconds.

Built with Next.js 16, React 19, TypeScript, Tailwind CSS 4, and Google Gemini.

---

## Features

- **Automated repo analysis** — downloads a commit-pinned snapshot of a public GitHub repo, records incomplete downloads, and counts files/folders/lines of code
- **Tech stack detection** — deterministic framework & language identification from config files (`package.json`, `Dockerfile`, etc.)
- **Interactive structure viewer** — resizable 3-pane explorer with syntax-highlighted code viewer, file search, and inspector sidebar
- **AI summary** — balanced, critical project overview via Google Gemini
- **AI chat** — RAG-style Q&A across your codebase (keyword index → relevant files → Gemini)
- **README generator** — one-click generation of professional project READMEs
- **Health insights** — computed scores for health, maintainability, documentation, and architecture
- **Dark/light theme** — full dual-theme support persisted to localStorage
- **Cleanup** — local server sessions are pruned after 1 hour; hosted storage lifecycle requires separate configuration

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19, TypeScript, Tailwind CSS 4 |
| Animation | Motion (Framer Motion v12) |
| AI | Google Gemini 2.5 Flash (`@google/genai`) |
| Repository ingestion | GitHub metadata/tree APIs and commit-pinned raw file downloads |
| Markdown | `react-markdown`, `rehype-highlight`, `remark-gfm` |
| Icons | Lucide React |
| Code highlighting | highlight.js / PrismJS |

---

## Getting Started

### Prerequisites

- Node.js 20+
- A [Google Gemini API key](https://aistudio.google.com/apikey) (free tier: 20 requests/day)

### Installation

```bash
git clone https://github.com/dan-seng/DevLaunch.git
cd DevLaunch
npm install
```

### Environment

Copy `.env.example` to `.env` and add your Gemini key:

```bash
cp .env.example .env
```

```
GEMINI_API_KEY=your_key_here
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Paste a GitHub URL and click **Analyze**.

### Production

```bash
npm run build
npm start
```

---

## Usage

1. **Landing page** — enter any public GitHub URL (or pick a sample repo)
2. **Analysis** — the server downloads a snapshot, scans, detects tech, computes insights, and builds a search index
3. **Dashboard** — eight views to explore the result:
   - **Overview** — score, file stats, language distribution, quick navigation
   - **Architecture Map** — interactive dependency graph with folder grouping, cycle inspection, and explorer jump
   - **Tech Stack** — languages, frameworks, dependencies, entry points
   - **Project Structure** — interactive file tree with code viewer and inspector
   - **AI Summary** — auto-generated project summary (requires Gemini)
   - **AI Chat** — ask questions about the codebase (requires Gemini)
   - **README Generator** — generate a formatted README (requires Gemini)
   - **Insights** — health scores, dependency analysis, structural metrics

---

## API

All routes are under `/api/v1/`:

| Method | Route | Description |
|---|---|---|
| POST | `/analyze` | Start analysis (NDJSON stream) |
| GET | `/analysis/:id` | Get stored analysis result |
| DELETE | `/analysis/:id` | Delete analysis + cloned repo |
| GET | `/analysis/:id/architecture?revision=` | Get or poll architecture graph |
| POST | `/analysis/:id/architecture?revision=` | Start or reuse architecture analysis |
| POST | `/analysis/:id/summary` | Generate AI summary |
| POST | `/analysis/:id/chat` | Ask a question |
| POST | `/analysis/:id/readme` | Generate README |
| GET | `/analysis/:id/file?path=` | Read file contents |

---

## Project Structure

```
app/
  page.tsx                  # Main client app (landing → analyzing → dashboard)
  layout.tsx                # Root layout with fonts and ThemeProvider
  privacy/page.tsx          # Privacy policy
  terms/page.tsx            # Terms of service
  api/v1/                   # All API routes
components/                 # 21 React components + 4 UI primitives
  landing-page.tsx          # Animated landing with typing terminal, dot grid
  dashboard.tsx             # Dashboard layout with sidebar routing
  sidebar.tsx               # Navigation + theme toggle + mobile overlay
  structure-view.tsx        # 3-pane file explorer + code viewer
  chat-view.tsx             # AI chat UI
  readme-view.tsx           # README preview/raw/copy/generate
  bg-glow.tsx               # Theme-aware background gradient
  cursor-dots.tsx           # Interactive canvas dot grid
  typing-terminal.tsx       # Typewriter terminal animation
  theme-provider.tsx        # Dark/light context + localStorage
services/                   # 7 backend services
  analysis.service.ts       # Pipeline orchestrator + store + pruning
  github.service.ts         # Clone, validate, metadata, cleanup
  ai.service.ts             # Gemini integration
  file.service.ts           # File walk, read, count
  framework.service.ts      # Config-file-based framework detection
  language.service.ts       # Extension-based language detection
  repositoryIndex.service.ts # Keyword index for AI chat
```

---

## License

MIT

## Repository snapshots

New analyses include optional `snapshot` metadata: repository identity, commit SHA,
downloaded-file manifest (path, blob SHA, byte size), skipped entries, warnings, and
`partial` status. All source requests use the resolved commit, even if the default
branch moves during analysis. A truncated GitHub tree or skipped file marks the
snapshot partial. The Architecture Map evaluates graph completeness separately:
skipped TypeScript/JavaScript source or resolution configuration keeps the graph
partial, while skipped non-code assets remain visible in findings without
downgrading the code dependency map. A truncated tree always keeps the map partial.

Source lives in `temp/<analysisId>/source/`, with generated `context.json` and
`.analysis.json` beside that directory. On Vercel the base is `/tmp/devlaunch`.
Older analyses without snapshot metadata remain readable through their stored
file tree; they require a rescan for future revision-backed architecture analysis.
File access is restricted to listed files within the source root. Public
repositories only are supported; repository code and build scripts are not executed.

Default ingestion limits are 5,000 file download attempts, 200 MiB of streamed
source data, 1 MiB per file, eight concurrent raw-file downloads, and a 120-second
ingestion deadline. Snapshot manifests are sorted after downloads complete.
Oversized responses are cancelled while reading. GitHub JSON responses are
separately capped at 16 MiB.
These are application bounds, not a guarantee that a hosting platform permits
that execution duration. Process memory and temporary disk remain non-durable;
Architecture Map is available on a local Node server; hosted job execution and
shared snapshot storage are not configured. The chat index remains process-local.
Snapshot completeness concerns downloads; the existing explorer still filters
generated directories, asset types, and deeply nested files.

Run `npm test` for mocked ingestion and analysis integration tests (no network or
AI key needed). The test runner uses the installed TypeScript compiler and Node's
built-in test APIs, compiling to a temporary directory removed after the run.

## TS/JS dependency engine

The reusable engine is provided by the private npm workspace package
`@devlaunch/architecture-core`. Its public `analyzeSnapshot(sourceRoot, snapshot,
optionalLimits)` API reads the existing downloaded source;
it does not fetch files, execute code, install packages, or load Reporbit's
host dependencies to resolve repository imports. Each analyzed file must match
its manifest's Git blob hash and byte count.

It supports `.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.cts`, `.mjs`, and `.cjs`,
including declaration files. The TypeScript Compiler API extracts imports,
reexports, type-only references, literal dynamic imports, import-equals, and
literal `require()` calls. A locally bound `require` is conservatively reported
as unsupported. Nearest tsconfig/jsconfig options, local config inheritance,
aliases, directory indexes, extension substitution, and supported package
imports are resolved against a virtual filesystem containing only snapshot files.
Without a config, the default is Bundler/ESNext resolution; with a config, its
settings and TypeScript defaults apply. Project references and unsupported
workspace mappings are not invented. Missing/invalid configs produce findings.

Graph output contains deterministic repository/revision-scoped file and edge
IDs, source line/column ranges, explicit external/unresolved/unsupported import
records, cycle groups, analyzer/compiler versions, input fingerprint, statistics,
and diagnostics. Explicitly declared package dependencies, Node built-ins, and
exact relative snapshot-backed asset imports can be external; unknown bare
imports stay unresolved. Other imports resolving outside TS/JS source remain
unsupported findings. Syntax-damaged files produce no outgoing edges. Cycles
include type-only flags and describe dependency structure,
not definite runtime failures. Results distinguish ready, partial, empty, and
unsupported-language snapshots.

Defaults bound loaded source/config files to 5,000, individual files to 1 MiB,
combined source/config bytes to 32 MiB, import references to 50,000, stored
diagnostics to 200, AST traversal to 2,000,000 nodes per file, resolver filesystem
operations to 1,000,000, and elapsed work to 10 seconds. The elapsed-time check
is cooperative: it cannot interrupt a synchronous compiler operation. This
module runs in a bounded worker behind the Architecture Map API. Local workers
have a hard deadline; hosted use still requires shared snapshot and job storage.
Partial results retain partial status and are not returned as ready results.
Actual read failures can change analysis completeness without changing the
manifest.

`npm test` checks hand-verified TS/JS fixture graphs, aliases and nested
configs, module conventions, parse errors, type-only cycles, snapshot containment,
resource bounds, and a spot-check of this project's source imports. Fixture
source is stored in JSON under `tests/fixtures/architecture` so it is not compiled
as application code.

## Architecture Map and Worker Execution

The interactive **Architecture Map** is in the dashboard sidebar. React Flow
renders a paged folder and file graph; Dagre lays out each displayed page.
Expanding a folder reveals the next level. Search, import/reexport and type-only
filters, cycle selection, zoom/pan/fit, and a source inspector help navigate
verified import relationships. The inspector shows incoming/outgoing edges and
source lines, with a path into Project Structure. Type-only edges use dashed
lines and an explicit label. This graph describes imports, not runtime calls.

Workers run in `worker_threads`, with two active slots, a local queue of up to
eight jobs, a 256 MiB worker heap, a 20-second hard timeout, and a 24 MiB graph
result limit. The local in-memory cache keeps up to 16 expiring results. Local
process restarts lose those jobs and cached results.

## Architecture Map jobs

Architecture Map runs through `/api/v1/analysis/:id/architecture` on a Node.js
server. A bounded worker queue limits execution to two active jobs and eight
queued jobs, caps the worker heap at 256 MiB, stops a worker after 20 seconds,
and keeps at most 16 small, expiring results in process memory. Results are
scoped to analysis ID and keyed by repository commit, snapshot completeness,
analyzer version, and TypeScript version. Deleted sessions cancel associated
jobs. A process restart loses these cached maps; requests can rebuild them while
the corresponding repository snapshot still exists.

No shared database, durable queue, or snapshot object storage is configured in
this repository. The API returns a clear 503 on Vercel instead of pretending a
process-local worker and `/tmp` snapshot are shared between serverless functions.
A hosted rollout needs shared snapshot storage, job/result persistence, tenant
scoping where private repositories are introduced, and a separately bounded
worker service. Local development uses the compiled trusted worker in
`.architecture-worker/`; `npm run predev` and `npm run prebuild` compile it. The
build traces that worker and TypeScript compiler into the architecture route.

The current UI has folder expansion, a 60-item page cap, path search, import / reexport
and type-only filters, cycle selection, incoming/outgoing evidence, and an
explorer handoff. Dagre lays out each displayed page. Client rendering is capped
to 60 nodes and 180 grouped edges; controls expose zoom, pan, and fit. Display
limits show a count of relationships outside the current view. The map is an
interactive dependency view, not a source/runtime execution trace.
