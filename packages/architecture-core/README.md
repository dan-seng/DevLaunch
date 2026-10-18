# @devlaunch/architecture-core

Private workspace package for snapshot-backed TypeScript and JavaScript architecture analysis. It has no React or Next.js dependency and does not publish or execute analyzed repository code.

## Build

From the repository root, run `npm run architecture-core:build`. This writes CommonJS modules and TypeScript declarations to `dist/`.

## API

```ts
import { analyzeSnapshot, findPotentialImpact } from "@devlaunch/architecture-core";
import type { RepositorySnapshot } from "@devlaunch/architecture-core";

const graph = analyzeSnapshot(repositoryRoot, snapshot, {
  maxFiles: 5_000,
  maxDurationMs: 10_000,
});
const impact = findPotentialImpact(graph.nodes, graph.edges, selectedFileId);
```

`analyzeSnapshot` reads only manifest-listed files whose Git blob hashes match the supplied snapshot. The result includes import evidence, route and framework relationships, diagnostics, partial-analysis state, and stable IDs scoped to repository and revision. All limits are optional overrides of the exported `DEFAULT_LIMITS`.

The `./worker` export is the Node worker-thread entry used by DevLaunch's bounded job runner. Consumer applications can use `analyzeSnapshot` directly in their own worker/job model. The package requires Node.js and TypeScript (`typescript` is a peer dependency).

This package is private and is not published. Distribution or publication requires separate approval.
