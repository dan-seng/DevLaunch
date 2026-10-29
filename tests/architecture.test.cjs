const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, symlinkSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname } = require('node:path');
const { analyzeSnapshot } = require(join(process.env.TEST_OUTPUT, 'lib/architecture/graph-builder.js'));
const { findCycles } = require(join(process.env.TEST_OUTPUT, 'lib/architecture/cycles.js'));

function fixture(t, files, extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'architecture-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest = Object.entries(files).map(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
    const buffer = Buffer.from(content);
    return { path, bytes: buffer.length, sha: createHash('sha1').update(`blob ${buffer.length}\0`).update(buffer).digest('hex') };
  });
  const snapshot = { schemaVersion: 1, repositoryId: 'fixture/repo', revision: 'a'.repeat(40), files: manifest, skipped: [], warnings: [], partial: false, downloadedBytes: manifest.reduce((n, f) => n + f.bytes, 0), ...extra };
  return { root, snapshot, analyze: (limits) => analyzeSnapshot(root, snapshot, limits) };
}
function edgeRows(graph) {
  const paths = new Map(graph.nodes.map((node) => [node.id, node.path]));
  return graph.edges.map((edge) => [paths.get(edge.from), paths.get(edge.to), edge.kind, edge.typeOnly, edge.source.startLine]);
}
for (const name of ['ts-app', 'js-app']) {
  test(`hand-checked ${name} fixture: exact targets, edge kinds and evidence lines`, (t) => {
    const data = JSON.parse(readFileSync(join(__dirname, 'fixtures/architecture', `${name}.json`), 'utf8'));
    const graph = fixture(t, data.files).analyze();
    assert.deepEqual(edgeRows(graph), data.expectedEdges);
    assert.equal(graph.status, 'ready', JSON.stringify(graph.diagnostics));
    for (const edge of graph.edges) {
      assert.equal(edge.evidence, 'verified');
      const line = data.files[edge.source.path].split('\n')[edge.source.startLine - 1];
      const evidence = line.slice(edge.source.startColumn - 1, edge.source.endColumn - 1);
      assert.ok(evidence.includes(edge.specifier));
      assert.match(evidence, /^(import|export|require)/);
    }
    assert.equal(graph.imports.length, 1);
    assert.equal(graph.imports[0].status, 'external');
    if (name === 'ts-app') assert.equal(graph.cycles.length, 1);
  });
}
test('nested configs, local extends and inherited paths resolve relative to defining config', (t) => {
  const graph = fixture(t, {
    'tsconfig.base.json': '{"compilerOptions":{"baseUrl":".","paths":{"@shared/*":["shared/*"]}}}',
    'packages/app/tsconfig.json': '{"extends":"../../tsconfig.base.json"}',
    'packages/app/index.ts': "import '@shared/util';",
    'shared/util.ts': 'export {};',
  }).analyze();
  assert.equal(graph.status, 'ready', JSON.stringify(graph.diagnostics));
  assert.deepEqual(edgeRows(graph), [['packages/app/index.ts', 'shared/util.ts', 'imports', false, 1]]);
});
test('resolves extension substitution, directory index and type-only reexports/import types', (t) => {
  const graph = fixture(t, {
    'index.ts': "import './folder';\nexport type { Model } from './model.js';\ntype M = import('./model').Model;\nimport { type Model } from './model';\nimport dep = require('./folder');",
    'folder/index.ts': 'export {};', 'model.ts': 'export interface Model {}',
  }).analyze();
  assert.equal(graph.edges.length, 5);
  assert.deepEqual(graph.edges.map((e) => e.typeOnly), [false, true, true, true, false]);
  assert.equal(graph.status, 'ready');
});
test('resolves directory imports from nested files back to the repository root', (t) => {
  const graph = fixture(t, {
    'index.js': 'module.exports = 1;',
    'examples/auth/index.js': "module.exports = require('../..');",
  }).analyze();
  assert.deepEqual(edgeRows(graph), [['examples/auth/index.js', 'index.js', 'imports', false, 1]]);
  assert.equal(graph.status, 'ready');
});
test('NodeNext respects ESM extension requirements and supports explicit cjs/mjs/cts/mts', (t) => {
  const graph = fixture(t, {
    'tsconfig.json': '{"compilerOptions":{"module":"nodenext","moduleResolution":"nodenext"}}',
    'package.json': '{"type":"module"}',
    'main.mts': "import './other.mjs';\nimport './other';\nimport c = require('./legacy.cjs');",
    'other.mts': 'export {};', 'legacy.cts': 'export = 1;',
  }).analyze();
  assert.deepEqual(edgeRows(graph).map((r) => r.slice(0, 2)), [['main.mts', 'other.mts'], ['main.mts', 'legacy.cts']]);
  assert.equal(graph.imports.length, 1);
  assert.equal(graph.imports[0].specifier, './other');
  assert.equal(graph.imports[0].status, 'unresolved');
});
test('invalid/missing config extends blocks guessed resolution and never sees host node_modules', (t) => {
  const graph = fixture(t, {
    'tsconfig.json': '{"extends":"next/tsconfig.json"}',
    'index.ts': "import './local';\nimport 'typescript';", 'local.ts': 'export {};',
  }).analyze();
  assert.equal(graph.edges.length, 0);
  assert.ok(graph.diagnostics.some((d) => d.code === 'config-error'));
  assert.ok(graph.imports.every((i) => i.status === 'unresolved'));
});
test('config inheritance cycles become diagnostics', (t) => {
  const graph = fixture(t, { 'tsconfig.json': '{"extends":"./base.json"}', 'base.json': '{"extends":"./tsconfig.json"}', 'index.ts': "import './local';", 'local.ts': 'export {};' }).analyze();
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.partial, true);
  assert.ok(graph.diagnostics.some((d) => d.code === 'config-error'));
});
test('computed, shadowed require, unresolved aliases and packages are explicit findings', (t) => {
  const graph = fixture(t, {
    'package.json': '{"dependencies":{"react":"*","@workspace/core":"workspace:*"}}',
    'tsconfig.json': '{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}',
    'index.ts': "import 'react';\nimport '@/missing';\nimport 'not-installed';\nimport '@workspace/core';\nimport(name);\nfunction f(require: Function) { require('./local'); }",
    'local.ts': 'export {};',
  }).analyze();
  assert.equal(graph.edges.length, 0);
  assert.deepEqual(graph.imports.map((i) => i.status), ['external', 'unresolved', 'unresolved', 'unresolved', 'unsupported', 'unsupported']);
  assert.equal(graph.partial, true);
});
test('syntax errors suppress edges from damaged files but preserve other analysis', (t) => {
  const graph = fixture(t, { 'bad.ts': "import './good';\nconst = ;", 'good.ts': "import './target';", 'target.ts': 'export {};' }).analyze();
  assert.equal(graph.partial, true);
  assert.equal(graph.edges.length, 1);
  assert.equal(graph.edges[0].source.path, 'good.ts');
  assert.ok(graph.diagnostics.some((d) => d.path === 'bad.ts' && d.code === 'parse-error'));
});
test('detects self loops and type-only cycles without calling them runtime failures', (t) => {
  const graph = fixture(t, { 'a.ts': "import type { B } from './b'; export interface A {}", 'b.ts': "import type { A } from './a'; export interface B {}", 'self.ts': "import './self';" }).analyze();
  assert.equal(graph.cycles.length, 2);
  assert.equal(graph.cycles.filter((cycle) => cycle.includesTypeOnly).length, 1);
  assert.deepEqual(graph.cycles.map((cycle) => cycle.nodeIds.length).sort(), [1, 2]);
});
test('IDs and output are deterministic across manifest order, change when revision changes', (t) => {
  const data = fixture(t, { 'a.ts': "import './b';", 'b.ts': 'export {};' });
  const first = data.analyze();
  data.snapshot.files.reverse();
  assert.deepEqual(data.analyze(), first);
  data.snapshot.revision = 'c'.repeat(40);
  assert.notEqual(data.analyze().nodes[0].id, first.nodes[0].id);
  assert.notEqual(data.analyze().inputFingerprint, first.inputFingerprint);
});
test('empty, unsupported and incomplete snapshots have distinct states', (t) => {
  assert.equal(fixture(t, {}).analyze().status, 'empty');
  assert.equal(fixture(t, { 'main.py': 'print(1)' }).analyze().status, 'unsupported');
  const graph = fixture(t, { 'index.ts': "import './missing';" }, { partial: true }).analyze();
  assert.equal(graph.status, 'partial');
  assert.match(graph.warnings[0], /incomplete/);
});
test('skipped non-code assets are disclosed without making the dependency graph partial', (t) => {
  const graph = fixture(t, { 'index.ts': 'export {};' }, {
    partial: true,
    skipped: [{ path: 'public/assets/vid.mp4', reason: 'File exceeds size limit' }],
  }).analyze();
  assert.equal(graph.status, 'ready');
  assert.equal(graph.partial, false);
  assert.ok(graph.warnings.some((warning) => warning.includes('outside the TypeScript and JavaScript dependency scope')));
  assert.ok(graph.warnings.some((warning) => warning.includes('public/assets/vid.mp4')));
});
test('skipped source files, resolution config, and truncated trees keep the graph partial', (t) => {
  for (const extra of [
    { partial: true, skipped: [{ path: 'src/feature.ts', reason: 'Download failed' }] },
    { partial: true, skipped: [{ path: 'tsconfig.json', reason: 'Download failed' }] },
    { partial: true, skipped: [{ path: 'public/assets/vid.mp4', reason: 'File exceeds size limit' }], warnings: ['GitHub returned a truncated tree.'] },
  ]) {
    const graph = fixture(t, { 'index.ts': 'export {};' }, extra).analyze();
    assert.equal(graph.status, 'partial');
    assert.equal(graph.partial, true);
  }
});
test('modified files, symlink escapes and non-manifest files never become source evidence', (t) => {
  const data = fixture(t, { 'index.ts': "import './hidden';", 'modified.ts': 'original', 'link.ts': 'original' });
  writeFileSync(join(data.root, 'hidden.ts'), 'export {};');
  writeFileSync(join(data.root, 'modified.ts'), 'modified');
  rmSync(join(data.root, 'link.ts'));
  symlinkSync(__filename, join(data.root, 'link.ts'));
  const graph = data.analyze();
  assert.deepEqual(graph.nodes.map((n) => n.path), ['index.ts']);
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.diagnostics.length, 2);
});
test('file, bytes, references, AST and host-operation limits return partial results', (t) => {
  const data = fixture(t, { 'a.ts': "import './b';\nimport './c';", 'b.ts': 'export {};', 'c.ts': 'export {};' });
  for (const limits of [{ maxFiles: 1 }, { maxTotalBytes: 1 }, { maxFileBytes: 1 }, { maxReferences: 1 }, { maxAstNodes: 1 }, { maxHostOperations: 1 }]) {
    const graph = data.analyze(limits);
    assert.equal(graph.status, 'partial', JSON.stringify(limits));
    assert.ok(graph.diagnostics.length);
  }
  assert.throws(() => data.analyze({ maxFiles: 0 }), /positive/);
});
test('diagnostic output is bounded', (t) => {
  const graph = fixture(t, { 'a.ts': 'const = ;', 'b.ts': 'const = ;', 'c.ts': 'const = ;' }).analyze({ maxDiagnostics: 1 });
  assert.equal(graph.diagnostics.length, 1);
  assert.ok(graph.warnings.some((warning) => warning.includes('suppressed')));
});
test('cycle traversal handles a long chain without recursive stack growth', () => {
  const nodes = Array.from({ length: 12000 }, (_, i) => ({ id: String(i) }));
  const edges = nodes.slice(1).map((node, i) => ({ id: `e${i}`, from: String(i), to: node.id, typeOnly: false }));
  assert.deepEqual(findCycles(nodes, edges, () => {}), []);
  edges.push({ id: 'back', from: '11999', to: '0', typeOnly: false });
  assert.equal(findCycles(nodes, edges, () => {})[0].nodeIds.length, 12000);
});
test('skipped nearest config prevents fallback to a different resolution mode', (t) => {
  const graph = fixture(t, { 'index.ts': "import './local';", 'local.ts': 'export {};' }, { partial: true, skipped: [{ path: 'tsconfig.json', reason: 'download failed' }] }).analyze();
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.imports[0].status, 'unresolved');
  assert.ok(graph.diagnostics.some((d) => d.code === 'missing-config'));
});
test('NodeNext module setting selects its own default moduleResolution', (t) => {
  const graph = fixture(t, { 'tsconfig.json': '{"compilerOptions":{"module":"nodenext"}}', 'package.json': '{"type":"module"}', 'index.ts': "import './local';", 'local.ts': 'export {};' }).analyze();
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.imports[0].status, 'unresolved');
});
test('invalid package metadata does not produce guessed internal edges', (t) => {
  const graph = fixture(t, { 'package.json': '{', 'index.ts': "import './local';", 'local.ts': 'export {};' }).analyze();
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.imports[0].status, 'unresolved');
});
test('outside-root aliases and config extends cannot resolve host files', (t) => {
  const graph = fixture(t, { 'tsconfig.json': '{"compilerOptions":{"baseUrl":"/","paths":{"escape":["etc/passwd"]}}}', 'index.ts': "import 'escape';" }).analyze();
  assert.equal(graph.edges.length, 0);
  assert.equal(graph.imports[0].status, 'unresolved');
});
test('package imports are resolved under NodeNext using the snapshot package.json', (t) => {
  const graph = fixture(t, {
    'tsconfig.json': '{"compilerOptions":{"module":"nodenext"}}',
    'package.json': '{"type":"module","imports":{"#util":"./util.js"}}',
    'index.ts': "import '#util';", 'util.ts': 'export {};',
  }).analyze();
  assert.deepEqual(edgeRows(graph), [['index.ts', 'util.ts', 'imports', false, 1]]);
});
test('elapsed-time guard reports partial analysis', (t) => {
  const data = fixture(t, { 'index.ts': 'export {};' });
  let clock = 0;
  t.mock.method(performance, 'now', () => clock++ * 100);
  const graph = data.analyze({ maxDurationMs: 1 });
  assert.equal(graph.status, 'partial');
  assert.ok(graph.diagnostics.some((d) => /time budget/.test(d.message)));
});
test('current DevLaunch source spot-check matches manually inspected imports', (t) => {
  const paths = ['tsconfig.json', 'package.json', 'app/page.tsx', 'components/dashboard.tsx', 'components/landing-page.tsx', 'hooks/use-local-storage.ts', 'lib/analysis-types.ts', 'lib/repository-snapshot.ts', 'data/types.ts'];
  const files = Object.fromEntries(paths.map((path) => [path, readFileSync(join(__dirname, '..', path), 'utf8')]));
  const graph = fixture(t, files).analyze();
  const appTargets = edgeRows(graph).filter((edge) => edge[0] === 'app/page.tsx').map((edge) => edge[1]).sort();
  assert.deepEqual(appTargets, ['components/dashboard.tsx', 'components/landing-page.tsx', 'data/types.ts', 'hooks/use-local-storage.ts', 'lib/analysis-types.ts']);
  assert.ok(graph.imports.some((entry) => entry.specifier === '@/components/analyzing-screen' && entry.status === 'unresolved'));
  assert.ok(graph.imports.some((entry) => entry.specifier === 'react' && entry.status === 'external'));
});
