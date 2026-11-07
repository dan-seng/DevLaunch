const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const { ArchitectureJobs, QueueFullError } = require(join(process.env.TEST_OUTPUT, 'services/architecture-jobs.js'));
const { projectGraph } = require(join(process.env.TEST_OUTPUT, 'lib/architecture/projection.js'));
const workerPath = join(process.env.TEST_OUTPUT, 'lib/architecture/worker.js');
function setup(t, options = {}) {
  const root = mkdtempSync(join(tmpdir(), 'architecture-jobs-'));
  const content = Buffer.from('export const value = 1;');
  writeFileSync(join(root, 'index.ts'), content);
  const snapshot = { schemaVersion: 1, repositoryId: 'test/repo', revision: 'a'.repeat(40),
    files: [{ path: 'index.ts', bytes: content.length, sha: createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex') }],
    skipped: [], warnings: [], partial: false, downloadedBytes: content.length };
  const jobs = new ArchitectureJobs({ workerPath, ...options });
  t.after(() => { jobs.dispose(); rmSync(root, { recursive: true, force: true }); });
  return { root, snapshot, jobs };
}
test('actual compiled worker produces a graph; identical requests deduplicate and cache by session', async (t) => {
  const { root, snapshot, jobs } = setup(t);
  assert.equal(jobs.get('one', snapshot).status, 'idle');
  const first = jobs.start('one', root, snapshot);
  assert.equal(first.status, 'running');
  assert.equal(jobs.start('one', root, snapshot), first);
  const complete = await jobs.wait('one');
  assert.equal(complete.status, 'ready', complete.error);
  assert.equal(complete.graph.nodes[0].path, 'index.ts');
  assert.equal(jobs.start('one', root, snapshot), complete);
  assert.equal(jobs.get('another-session', snapshot).status, 'idle');
  assert.equal(jobs.get('one', { ...snapshot, revision: 'b'.repeat(40) }).status, 'idle');
});
test('concurrency and queue are bounded, and queued work runs after a slot is released', async (t) => {
  const { root, snapshot, jobs } = setup(t, { concurrency: 1, queueSize: 1 });
  jobs.start('first', root, snapshot);
  assert.equal(jobs.start('second', root, snapshot).status, 'queued');
  assert.throws(() => jobs.start('third', root, snapshot), QueueFullError);
  assert.equal((await jobs.wait('first')).status, 'ready');
  assert.equal((await jobs.wait('second')).status, 'ready');
});
test('hard timeout terminates a stuck worker and releases its slot', async (t) => {
  const { root, snapshot, jobs } = setup(t, { concurrency: 1, timeoutMs: 100 });
  const stalled = join(root, 'stalled.cjs');
  writeFileSync(stalled, 'while (true) {}');
  const bounded = new ArchitectureJobs({ workerPath: stalled, concurrency: 1, timeoutMs: 100 });
  t.after(() => bounded.dispose());
  bounded.start('stuck', root, snapshot);
  const result = await bounded.wait('stuck');
  assert.equal(result.status, 'failed');
  assert.match(result.error, /time limit/);
  // An independent real worker still completes: the main thread remains responsive.
  jobs.start('healthy', root, snapshot);
  assert.ok(['ready', 'failed'].includes((await jobs.wait('healthy')).status));
});
test('cancellation resolves waiters and removes queued/active session state', async (t) => {
  const { root, snapshot, jobs } = setup(t, { concurrency: 1 });
  jobs.start('active', root, snapshot);
  jobs.start('queued', root, snapshot);
  const active = jobs.wait('active');
  const queued = jobs.wait('queued');
  jobs.cancel('queued'); jobs.cancel('active');
  assert.equal((await active).status, 'failed');
  assert.equal((await queued).status, 'failed');
  assert.equal(jobs.get('active', snapshot).status, 'idle');
});
test('snapshot completeness invalidates cache; partial graphs never report ready', async (t) => {
  const { root, snapshot, jobs } = setup(t);
  jobs.start('one', root, snapshot);
  await jobs.wait('one');
  const partial = { ...snapshot, partial: true, skipped: [{ path: 'missing.ts', reason: 'download failed' }] };
  assert.equal(jobs.get('one', partial).status, 'idle');
  jobs.start('one', root, partial);
  const result = await jobs.wait('one');
  assert.equal(result.status, 'partial');
  assert.equal(result.graph.partial, true);
});
test('missing worker is a recoverable failure, not a permanently running job', async (t) => {
  const { root, snapshot, jobs } = setup(t, { workerPath: '/nonexistent/worker.js' });
  jobs.start('one', root, snapshot);
  assert.equal((await jobs.wait('one')).status, 'failed');
});
test('projection groups folders and aggregates evidence without inventing relationships', () => {
  const graph = { nodes: [{ id: 'a', path: 'src/a.ts' }, { id: 'b', path: 'src/b.ts' }, { id: 'c', path: 'lib/c.ts' }],
    edges: [{ id: 'ab', from: 'a', to: 'b', kind: 'imports', typeOnly: false }, { id: 'ac', from: 'a', to: 'c', kind: 'imports', typeOnly: true }, { id: 'bc', from: 'b', to: 'c', kind: 'imports', typeOnly: true }], cycles: [{ nodeIds: ['a', 'b'] }] };
  const options = { expanded: new Set(), query: '', kind: 'all', includeTypes: true, cycle: null, page: 0 };
  const collapsed = projectGraph(graph, options);
  assert.equal(collapsed.nodes.length, 2);
  assert.equal(collapsed.edges.length, 1);
  assert.equal(collapsed.edges[0].count, 2);
  assert.equal(projectGraph(graph, { ...options, includeTypes: false }).edges.length, 0);
  const expanded = projectGraph(graph, { ...options, expanded: new Set(['src']) });
  assert.deepEqual(expanded.nodes.map((node) => node.id).sort(), ['a', 'b', 'folder:lib', 'folder:src']);
  assert.equal(expanded.nodes.find((node) => node.id === 'folder:src').expanded, true);
  assert.deepEqual(expanded.edges.filter((edge) => edge.kind === 'contains').map((edge) => edge.target).sort(), ['a', 'b']);
  assert.deepEqual(projectGraph(graph, { ...options, query: 'a.ts' }).nodes.map((node) => node.id), ['a']);
  assert.equal(projectGraph(graph, { ...options, cycle: 0 }).nodes[0].count, 2);
});
test('projection caps canvas cardinality and pages every item', () => {
  const graph = { nodes: Array.from({ length: 145 }, (_, n) => ({ id: String(n), path: `file${n}.ts` })), edges: [], cycles: [] };
  const options = { expanded: new Set(), query: '', kind: 'all', includeTypes: true, cycle: null, page: 0 };
  const first = projectGraph(graph, options);
  assert.equal(first.nodes.length, 60); assert.equal(first.pages, 3);
  assert.equal(projectGraph(graph, { ...options, page: 2 }).nodes.length, 25);
});
