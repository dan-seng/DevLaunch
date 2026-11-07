# DevLaunch Evolution — AI Implementation Instructions

> **Purpose:** Upgrade the existing DevLaunch application into a codebase intelligence platform with interactive architecture mapping, while preserving all working features.
>
> **Important naming decision:** **Reporbit is a provisional brand candidate, NOT an approved final name.** An exact-name software-related trademark application and related repository-analysis usage were identified during preliminary research. Do not buy domains, rename repositories/packages, migrate URLs, or deploy public-facing Reporbit branding until the owner expressly confirms clearance and approves the final name.

## 1. Your role and operating rules

You are the senior software engineer assigned to **update an existing repository**, not build a new app. First inspect the codebase, understand the real architecture, identify current features and data flow, and then implement incrementally.

1. **Inspect before coding.** Read `package.json`, framework configuration, routes, repository ingestion/clone pipeline, analysis logic, GitHub integration, AI/RAG integration, state management, file explorer, caching, and deployment configuration. Confirm assumptions against actual code; never invent file paths, services, APIs, or implementation details.
2. **Preserve backward compatibility.** Do not break repository import, tech detection, file explorer, search, AI summary/chat, README generator, health scores, authentication (if present), or existing routes.
3. **Prefer the existing stack.** DevLaunch is believed to use Next.js, TypeScript, React, Tailwind and Zustand; verify versions and libraries. Reuse existing infrastructure unless there is a documented reason not to.
4. **Small, reviewable changes.** Implement scoped milestones, run available checks after each, and report files changed, tests, and unresolved problems. Do not perform sweeping refactors unrelated to this brief.
5. **No hallucinated architecture.** Structural edges must come from code analysis and include source evidence. AI may explain the graph, not invent nodes or dependencies.
6. **Security first.** Treat remote repository code and metadata as untrusted. Do not execute cloned repository scripts, dependency installation, arbitrary shell commands from repo contents, or user-provided build steps. Never expose server tokens or repository source from other users.
7. **Ask before irreversible actions.** No production deployment, database destructive migration, public rebrand, package publication, or domain change without explicit approval.

## 2. Product direction

### Current product

DevLaunch analyzes GitHub repositories and (subject to confirmation from the code) includes repository browsing, tech-stack identification, structure exploration, AI summaries/chat, README generation, and repository health assessment.

### Target product

A **Codebase Intelligence Platform** that helps developers:

- Understand a repository's purpose, structure, and technologies.
- View interactive dependency and architecture graphs.
- Navigate directly between graph nodes and source files.
- Inspect incoming/outgoing dependencies and circular imports.
- Understand supported framework routes and service relationships.
- Later, investigate possible change impact and get grounded AI explanations.

**Suggested positioning:** “Understand any codebase. Visually.”

**Secondary tagline:** “Your codebase, in perspective.”

**Feature label:** **Architecture Map** (internally nicknamed RepoMap). Do not create a separate website or standalone repository for it.

## 3. Branding update — staged, configurable

### Safe to implement now

- Introduce centralized brand configuration for `productName`, `shortName`, `tagline`, `description`, canonical URL, social handles, and logo/asset paths.
- Keep the **current public product name DevLaunch** by default until final name approval.
- Add a cohesive design-token system and prototype the proposed orbital visual identity **without permanently applying Reporbit to public metadata, URLs, package names, or SEO**.
- Update landing-page messaging to emphasize codebase understanding, architecture exploration, and existing AI analysis.

### Visual direction

- Style: restrained, premium, developer-first, dark UI with excellent accessibility and a polished light-mode equivalent where supported.
- Suggested tokens (adapt to existing theme):
  - `--brand-bg: #0A1020` (deep navy)
  - `--brand-primary: #8277FF` (violet)
  - `--brand-accent: #59DDD0` (teal)
  - `--brand-surface: #172442`
  - `--brand-text: #F5F6FF`
- Logo motif: central repository node, orbital arc, and connected satellite nodes; visually recognizable at favicon size. Avoid generic planetary illustrations and excessive animation.
- Typography suggestions: Space Grotesk headings, Inter UI, JetBrains Mono code. Confirm licensing and loading strategy; maintain readable fallbacks.
- Ensure keyboard access, visible focus rings, contrast, reduced-motion support, responsive design, and no layout shift.

### Explicitly blocked until approval

- Public rename from DevLaunch to Reporbit.
- Domain purchase, DNS/canonical/redirect changes, GitHub repo/org rename, npm publication, product/legal claims of name availability.
- Replacing established public URLs and metadata with provisional branding.

## 4. Architecture Map — implementation scope

### MVP (P0)

1. Reuse the existing repository-fetching pipeline and analyzed source snapshot; **do not clone or download the same repository twice**.
2. Extract file-level import/export dependencies for **TypeScript and JavaScript** (`.ts`, `.tsx`, `.js`, `.jsx`; handle relevant module conventions where feasible).
3. Resolve relative imports and `tsconfig`/`jsconfig` aliases using project-aware resolution; handle unresolved/external imports explicitly rather than creating false edges.
4. Generate a typed graph with stable IDs, nodes, edges, file paths, evidence/source locations, and analysis metadata.
5. Provide **Architecture Map** navigation alongside the existing Overview, Explorer, AI, and Health features (adapt to actual navigation).
6. Interactive graph: pan, zoom, fit view, search, filter, module/folder grouping, and expand/collapse. Avoid dumping every node on the canvas at once.
7. Select node to show file path, outgoing/incoming dependencies, source evidence, and action to open the existing code explorer.
8. Detect circular import cycles, display them as findings, and allow highlighting relevant nodes.
9. Include empty, loading, unsupported-language, parse-error, partial-analysis, and large-repository states.
10. Add unit/integration tests and an example repository fixture.

### Next (P1)

- Next.js route mapping (App Router first where relevant).
- NestJS controller/module/service and dependency-injection mapping where static source evidence permits.
- Route-to-handler and selected call relationships, clearly marking **verified** versus **inferred** edges.
- Reverse-dependency / potential-change-impact view. Label as *potential impact*, not certainty.
- Grounded AI explanations for selected nodes or subgraphs, linking to source paths and line ranges.

### Later (P2)

- GitHub PR diff overlays and impact summaries.
- VS Code extension or reusable standalone analysis package.
- Further language support through appropriately selected parsers.
- Saved architecture views and collaboration features.

**Do not build P1/P2 before the P0 graph is reliable.**

## 5. Implementation design guidelines

### Parsing and graph modeling

Use the **TypeScript Compiler API** for the initial TS/JS analyzer, applying the repository's actual module-resolution settings. Keep parser/resolver/graph builder logic independent of React and Next.js so it can eventually be extracted as a package. Consider Tree-sitter only when broader multi-language support is required.

Initial types (adapt to existing naming conventions):

```ts
type NodeKind = 'file' | 'folder' | 'module' | 'component' | 'service' | 'route';
type EdgeKind = 'imports' | 'reexports' | 'calls' | 'injects' | 'handles_route';
type EvidenceKind = 'verified' | 'inferred';

interface SourceLocation {
  path: string;
  startLine?: number;
  endLine?: number;
}

interface ArchitectureNode {
  id: string; // stable and scoped to repository snapshot
  kind: NodeKind;
  label: string;
  path?: string;
  location?: SourceLocation;
  parentId?: string;
}

interface ArchitectureEdge {
  id: string;
  from: string;
  to: string;
  kind: EdgeKind;
  evidence: EvidenceKind;
  source?: SourceLocation;
}

interface ArchitectureGraph {
  schemaVersion: 1;
  repositoryId: string;
  revision: string; // e.g. commit SHA
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
  warnings: string[];
  partial: boolean;
}
```

For MVP, support `file` nodes and `imports`/`reexports` edges first. Add framework-level nodes only with corresponding tested resolvers. Don't confuse imports with actual runtime calls.

### Graph user interface

- Prefer **React Flow** if compatible with the project's current React version; validate before installing.
- Use ELK.js or another suitable layout engine for automatic layout; avoid performing heavy layout on every React render.
- Present a high-level folder/module view first. Reveal specific files and edges as users drill down.
- Clicking a node should synchronize with the existing source explorer; use shared repository/revision identity to avoid showing mismatched source.
- Consider a dedicated feature store (Zustand if already installed) for selection, filters, expanded groups, and viewport state, but avoid duplicating server-state caching.
- Use accessible non-color indicators for edge types and issues.

### Integration and runtime

- Identify the current ingestion artifacts before implementing a new persistence format. Reuse them if adequate.
- Cache graphs by repository identity, **commit SHA**, analyzer version, and relevant configuration; invalidate when inputs change.
- Keep expensive parsing off the browser main thread and out of latency-sensitive request paths.
- Evaluate Vercel time/memory/storage limits against actual repo sizes. If necessary, use a bounded worker/job workflow and asynchronous status polling; don't assume a serverless request can analyze a large monorepo.
- Enforce limits on repo size, file count, input sizes, recursion/dependency traversal, execution time, graph cardinality, and job concurrency.
- Protect against GitHub API abuse and SSRF, sanitize file paths/URLs, and avoid logging secrets or repository contents.
- For private repositories (if supported), enforce authorization checks and strict tenant isolation for caches and responses.

## 6. Suggested integration layout (illustrative only)

**Inspect the existing structure first.** Don't create these exact paths if the project already has equivalent modules.

```text
src/
  features/
    architecture/
      components/
        ArchitectureCanvas.tsx
        NodeInspector.tsx
        GraphToolbar.tsx
      hooks/
      store/
  lib/
    architecture/
      scanner.ts
      parser.ts
      resolver.ts
      graph-builder.ts
      cycles.ts
      analyzers/
        typescript.ts
        nextjs.ts         # P1
        nestjs.ts         # P1
  types/
    architecture.ts
```

## 7. Proposed milestone sequence

### Milestone 0 — Audit and implementation plan

- Map existing route structure, APIs, data flow, repository ingestion, analysis artifacts, state, and infrastructure.
- Identify a small set of representative fixture repositories.
- Create a concise implementation proposal: reusable modules, new interfaces/endpoints, potential breaking changes, performance/security risks, and tests.
- **Show the proposal before making broad structural changes.**

### Milestone 1 — Analysis engine

- Build deterministic TS/JS dependency extraction and resolution.
- Add graph schema, stable IDs, cycle detection, errors/warnings, fixtures, and tests.
- Validate results on known repositories against manually checked imports.

### Milestone 2 — UI integration

- Add Architecture Map entry to the existing repository analysis screen.
- Render grouped graph and source inspector integration.
- Implement searching, filtering, expansion, loading/error/empty states.

### Milestone 3 — Framework intelligence

- Implement Next.js routes and NestJS controllers/services where supported.
- Add evidence links and confidence/verification labels.

### Milestone 4 — AI + performance

- Use graph evidence as context for AI explanations; avoid ungrounded assertions.
- Add caching, bounded job execution, profiling and large-repository UX improvements.

### Milestone 5 — Branding rollout (only after explicit approval)

- Finalize legally checked name, domain, logo and tagline.
- Update public UI, metadata, favicon, Open Graph images, docs, and repositories as approved.
- Add redirects/canonical updates and monitor existing inbound links.

## 8. Acceptance criteria

The P0 upgrade is complete only when:

- [ ] All existing core DevLaunch flows still pass their checks.
- [ ] A supported GitHub TS/JS repo can be analyzed without duplicate fetching.
- [ ] Architecture Map displays a useful grouped dependency graph.
- [ ] Import edges are supported by actual source code and unresolved imports are marked appropriately.
- [ ] Clicking a graph node navigates to the corresponding source file.
- [ ] Incoming/outgoing dependencies and circular imports can be inspected.
- [ ] Graph remains navigable on a moderately sized test repo; limits and failure states are communicated.
- [ ] Public repository code is never executed as part of analysis.
- [ ] Type checks, linting and relevant tests pass (or failures are explicitly reported with causes).
- [ ] Existing public brand stays **DevLaunch** until final name approval.
- [ ] Documentation describes capabilities, supported languages, limitations, and local/hosted processing.

## 9. Required response format from the implementing AI

Before coding, respond with:

1. **Current architecture discovered** — actual files/modules with paths.
2. **Reuse plan** — what can be leveraged from DevLaunch today.
3. **Proposed changes** — precise modules/files and interfaces.
4. **Risks and tradeoffs** — analysis accuracy, scale, privacy, Vercel deployment.
5. **Implementation order** — first smallest mergeable milestone.

After each milestone, respond with:

- Files created/modified.
- Key technical decisions and why.
- Commands executed and test results.
- Known gaps or regressions.
- What should be done next.

**Begin by auditing the existing repository. Do not replace DevLaunch or implement the entire roadmap in one unreviewed pass.**
