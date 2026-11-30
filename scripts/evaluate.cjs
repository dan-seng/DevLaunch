const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, readdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname } = require('node:path');
const { spawnSync } = require('node:child_process');

const scratch = mkdtempSync(join(tmpdir(), 'reporbit-evaluation-'));
try {
  for (const args of [
    ['--project', 'packages/architecture-core/tsconfig.json'],
    ['--project', 'tests/tsconfig.json', '--outDir', join(scratch, 'compiled')],
  ]) {
    const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', ...args], { stdio: 'inherit' });
    if (result.status !== 0) throw new Error('Evaluation compilation failed');
  }
  const core = require('@devlaunch/architecture-core');
  const { RepositoryIndexService } = require(join(scratch, 'compiled/services/repositoryIndex.service.js'));
  const dataset = 'tests/fixtures/evaluation/v1';
  const results = [];
  let peakObservedRssBytes = process.memoryUsage().rss;
  for (const name of readdirSync(dataset).filter((name) => name.endsWith('.json')).sort()) {
    const fixture = JSON.parse(readFileSync(join(dataset, name), 'utf8'));
    const root = join(scratch, fixture.id);
    const files = Object.entries(fixture.files).map(([path, content]) => {
      assert.ok(!path.startsWith('/') && !path.split('/').includes('..'), 'fixture path must stay inside its root');
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
      const bytes = Buffer.from(content);
      return { path, bytes: bytes.length, sha: createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex') };
    });
    const snapshot = {
      schemaVersion: 1, repositoryId: `fixtures/${fixture.id}`, revision: 'a'.repeat(40), files,
      skipped: [], warnings: fixture.partial ? ['Fixture tree is truncated.'] : [], partial: !!fixture.partial,
      downloadedBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    };
    const started = performance.now();
    const graph = core.analyzeSnapshot(root, snapshot);
    const architectureMs = performance.now() - started;
    if (fixture.expected.status) assert.equal(graph.status, fixture.expected.status, fixture.id);
    assert.deepEqual([...new Set(graph.routeNodes.map((node) => node.routePath))].sort(), fixture.expected.routePaths);
    assert.equal(graph.cycles.length, fixture.expected.cycleCount);
    assert.equal(graph.imports.filter((item) => item.status === 'unsupported').length, fixture.expected.unsupportedImports);
    for (const edge of [...graph.edges, ...graph.routeEdges]) {
      assert.equal(edge.evidence, 'verified');
      const lines = fixture.files[edge.source.path].split(/\r?\n/);
      assert.ok(edge.source.startLine >= 1 && edge.source.endLine <= lines.length);
    }

    const index = new RepositoryIndexService();
    index.buildIndex(fixture.id, Object.entries(fixture.files).map(([path, content]) => ({ path, content })));
    const queries = fixture.expected.queries.map((query) => {
      const start = performance.now();
      const refs = index.query(fixture.id, query.question, { limit: 5 });
      const retrievalMs = performance.now() - start;
      const paths = new Set(refs.map((ref) => ref.path));
      const recallAt5 = query.relevantPaths.filter((path) => paths.has(path)).length / query.relevantPaths.length;
      assert.equal(recallAt5, 1, `${fixture.id}: relevant source missing from top five`);
      for (const ref of refs) {
        assert.ok(!fixture.expected.excludedEvidencePaths.includes(ref.path));
        assert.ok(fixture.files[ref.path] !== undefined);
        assert.ok(ref.startLine >= 1 && ref.endLine >= ref.startLine && ref.endLine <= fixture.files[ref.path].split(/\r?\n/).length);
      }
      return { recallAt5, evidenceRangeValidity: 1, retrievedChunks: refs.length, retrievalMs: Number(retrievalMs.toFixed(3)) };
    });
    index.deleteIndex(fixture.id);
    peakObservedRssBytes = Math.max(peakObservedRssBytes, process.memoryUsage().rss);
    results.push({ fixture: fixture.id, status: graph.status, files: files.length, routes: graph.routeNodes.length, cycles: graph.cycles.length, architectureMs: Number(architectureMs.toFixed(3)), queries });
  }
  const report = {
    schemaVersion: 1, datasetVersion: 'v1', generatedAt: new Date().toISOString(),
    runtime: process.version, analyzerVersion: core.ANALYZER_VERSION,
    frameworkVersion: require('next/package.json').version,
    compilerVersion: require('typescript/package.json').version,
    passed: true, fixtures: results,
    peakObservedRssBytes,
    memoryMeasurement: 'Observed evaluation-process RSS, excluding compiler child processes; not a sampled peak or production capacity test.',
    ai: { providerCalls: 0, tokens: null, cost: null, answerAccuracy: null, note: 'Offline evaluation. No provider called; AI answer accuracy, token usage and cost are not measured.' },
  };
  const outputIndex = process.argv.indexOf('--output');
  if (outputIndex >= 0) {
    const output = process.argv[outputIndex + 1];
    if (!output) throw new Error('--output requires a file path');
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
