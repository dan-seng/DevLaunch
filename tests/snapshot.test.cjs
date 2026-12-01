const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync, writeFileSync, symlinkSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { cloneRepository, validateRepository, fetchPublicPullRequestDiff } = require(join(process.env.TEST_OUTPUT, 'services/github.service.js'));
const { resolveRepositoryFile } = require(join(process.env.TEST_OUTPUT, 'lib/repository-path.js'));
const revision = 'a'.repeat(40);
const blob = (path, extra = {}) => ({ path, type: 'blob', mode: '100644', sha: 'b'.repeat(40), ...extra });
function mockGithub(t, entries, contents = {}, truncated = false) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url);
    if (url === 'https://api.github.com/repos/owner/repo') return Response.json({ private: false, name: 'repo', full_name: 'owner/repo', default_branch: 'feature/main' });
    if (url.endsWith('/commits/feature%2Fmain')) return Response.json({ sha: revision });
    if (url.endsWith(`/git/trees/${revision}?recursive=1`)) return Response.json({ tree: entries, truncated });
    assert.ok(url.includes(`/${revision}/`), 'raw download must use commit, not branch');
    const path = decodeURIComponent(url.split(`/${revision}/`)[1]);
    return contents[path] instanceof Response ? contents[path] : new Response(contents[path] ?? 'export const x = 1;');
  });
  return calls;
}
function temporary(t) {
  const base = mkdtempSync(join(tmpdir(), 'snapshot-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  return base;
}
test('pins all downloads and tree to one commit, reuses metadata, preserves bytes and source names', async (t) => {
  const base = temporary(t);
  const bytes = new Uint8Array([0, 255, 128, 10]);
  const calls = mockGithub(t, [blob('context.json'), blob('.analysis.json'), blob('asset.bin')], { 'context.json': '{"original":true}', '.analysis.json': 'source', 'asset.bin': new Response(bytes) });
  const result = await cloneRepository('https://github.com/owner/repo.git', 'analysis_123_test', { basePath: base });
  assert.equal(result.snapshot.revision, revision);
  assert.equal(result.snapshot.partial, false);
  assert.equal(result.metadata.name, 'repo');
  assert.equal(calls.filter((u) => u === 'https://api.github.com/repos/owner/repo').length, 1);
  assert.equal(readFileSync(join(result.path, 'context.json'), 'utf8'), '{"original":true}');
  assert.deepEqual(readFileSync(join(result.path, 'asset.bin')), Buffer.from(bytes));
  assert.equal(result.path, join(base, 'analysis_123_test/source'));
  await assert.rejects(cloneRepository('https://github.com/owner/repo', 'analysis_123_test', { basePath: base }), /EEXIST/);
});
test('reports truncated trees, unsafe paths, symlinks, oversize and failed downloads', async (t) => {
  const base = temporary(t);
  mockGithub(t, [blob('../escape'), blob('/absolute'), blob('link', { mode: '120000' }), blob('large', { size: 100 }), blob('missing'), blob('ok')], { missing: new Response('', { status: 404 }) }, true);
  const { snapshot } = await cloneRepository('https://github.com/owner/repo', 'analysis_124_test', { basePath: base, limits: { fileBytes: 50 } });
  assert.equal(snapshot.partial, true);
  assert.equal(snapshot.skipped.length, 5);
  assert.deepEqual(snapshot.files.map((f) => f.path), ['ok']);
  assert.match(snapshot.warnings[0], /truncated/);
  assert.equal(existsSync(join(base, 'escape')), false);
});
test('enforces streamed byte budgets and cancels oversized responses', async (t) => {
  let cancelled = false;
  const response = new Response(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(12)); }, cancel() { cancelled = true; } }));
  mockGithub(t, [blob('large'), blob('later')], { large: response });
  const { snapshot } = await cloneRepository('https://github.com/owner/repo', 'analysis_125_test', { basePath: temporary(t), limits: { bytes: 10, fileBytes: 10 } });
  assert.equal(cancelled, true);
  assert.equal(snapshot.files.length, 0);
  assert.equal(snapshot.skipped.length, 2);
});
test('file attempt limit includes failed requests', async (t) => {
  const calls = mockGithub(t, [blob('missing'), blob('later')], { missing: new Response('', { status: 404 }) });
  const { snapshot } = await cloneRepository('https://github.com/owner/repo', 'analysis_126_test', { basePath: temporary(t), limits: { files: 1 } });
  assert.equal(snapshot.skipped.length, 2);
  assert.equal(calls.filter((u) => u.includes('raw.githubusercontent')).length, 1);
});
test('downloads files concurrently within the configured cap and returns deterministic manifests', async (t) => {
  const entries = [blob('empty.txt', { size: 0 }), ...Array.from({ length: 8 }, (_, index) => blob(`src/${String(index).padStart(2, '0')}.js`))].reverse();
  let active = 0;
  let maximumActive = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === 'https://api.github.com/repos/owner/repo') return Response.json({ private: false, name: 'repo', full_name: 'owner/repo', default_branch: 'main' });
    if (url.endsWith('/commits/main')) return Response.json({ sha: revision });
    if (url.endsWith(`/git/trees/${revision}?recursive=1`)) return Response.json({ tree: entries });
    active++;
    maximumActive = Math.max(maximumActive, active);
    await new Promise((resolve) => setTimeout(resolve, 10));
    active--;
    return new Response(url.endsWith('/empty.txt') ? '' : 'export {};');
  });
  const { snapshot } = await cloneRepository('https://github.com/owner/repo', 'analysis_129_test', {
    basePath: temporary(t), limits: { downloadConcurrency: 3 },
  });
  assert.equal(maximumActive, 3);
  assert.equal(snapshot.files.length, 9);
  assert.equal(snapshot.files.find((file) => file.path === 'empty.txt').bytes, 0);
  assert.deepEqual(snapshot.files.map((file) => file.path), [...snapshot.files.map((file) => file.path)].sort());
  assert.equal(snapshot.partial, false);
});
test('rejects invalid URLs and session IDs before fetching', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('must not fetch'); });
  for (const url of ['https://github.com.evil/owner/repo', 'https://user@github.com/owner/repo', 'https://github.com/owner/repo/tree/main', 'https://github.com/owner/repo?x=y']) assert.equal((await validateRepository(url)).valid, false);
  await assert.rejects(cloneRepository('https://github.com/owner/repo', '../outside'), /Invalid analysis ID/);
  await assert.rejects(cloneRepository('https://github.com/owner/repo', 'analysis_130_test', { basePath: temporary(t), limits: { downloadConcurrency: 17 } }), /concurrency limit/);
});
test('file containment rejects sibling prefix and symlink escapes', (t) => {
  const base = temporary(t);
  const root = join(base, 'source');
  mkdirSync(root); mkdirSync(join(base, 'source-other'));
  writeFileSync(join(root, 'ok.ts'), 'ok');
  writeFileSync(join(base, 'source-other/secret'), 'secret');
  symlinkSync(join(base, 'source-other/secret'), join(root, 'link'));
  assert.equal(resolveRepositoryFile(root, 'ok.ts'), join(root, 'ok.ts'));
  for (const path of ['../source-other/secret', 'link', '/etc/passwd', 'a/../ok.ts', 'a\\b']) assert.equal(resolveRepositoryFile(root, path), null);
});
test('analysis integration preserves source, stores artifacts separately, supports legacy reads and deletes entire session', async (t) => {
  const { analyzeRepository, getAnalysis, readAnalysisFile, deleteAnalysis } = require(join(process.env.TEST_OUTPUT, 'services/analysis.service.js'));
  mockGithub(t, [blob('context.json'), blob('.analysis.json'), blob('index.ts')], { 'context.json': '{"original":true}', '.analysis.json': 'original' });
  const progress = [];
  const result = await analyzeRepository('https://github.com/owner/repo', (step) => progress.push(step));
  t.after(() => deleteAnalysis(result.analysisId));
  assert.deepEqual(progress, [0, 1, 2, 3, 4, 5]);
  assert.equal(result.projectName, 'repo');
  const { repositoryIndexService } = require(join(process.env.TEST_OUTPUT, 'services/repositoryIndex.service.js'));
  assert.equal(repositoryIndexService.hasIndex(result.analysisId), false, 'ordinary scans do not build the AI index');
  assert.equal(result.snapshot.revision, revision);
  assert.ok(result.insights.health);
  assert.deepEqual(result.scoring, { version: 2, revision, complete: true });
  const repeat = await analyzeRepository('https://github.com/owner/repo');
  t.after(() => deleteAnalysis(repeat.analysisId));
  assert.deepEqual(repeat.insights, result.insights);
  assert.deepEqual(repeat.healthChecks, result.healthChecks);
  assert.equal(readAnalysisFile(result, 'context.json'), '{"original":true}');
  assert.equal(readAnalysisFile(result, '.analysis.json'), 'original');
  assert.equal(readAnalysisFile(result, '../context.json'), null);
  const session = join(result.repoPath, '..');
  assert.equal(JSON.parse(readFileSync(join(session, 'context.json'), 'utf8')).projectName, 'repo');
  const legacy = { ...result, snapshot: undefined };
  assert.equal(readAnalysisFile(legacy, 'index.ts'), 'export const x = 1;');
  writeFileSync(join(result.repoPath, 'unlisted.ts'), 'hidden');
  assert.equal(readAnalysisFile(result, 'unlisted.ts'), null);
  assert.equal(readAnalysisFile(legacy, 'unlisted.ts'), null);
  assert.equal(getAnalysis('../outside'), undefined);
  deleteAnalysis(result.analysisId);
  assert.equal(existsSync(session), false);
  assert.equal(getAnalysis(result.analysisId), undefined);
});
test('incomplete evidence is not marked complete for ranking', async (t) => {
  const { analyzeRepository, deleteAnalysis } = require(join(process.env.TEST_OUTPUT, 'services/analysis.service.js'));
  mockGithub(t, [blob('index.ts')], {}, true);
  const result = await analyzeRepository('https://github.com/owner/repo');
  t.after(() => deleteAnalysis(result.analysisId));
  assert.deepEqual(result.scoring, { version: 2, revision, complete: false });
});
test('rejects private repositories before downloading source', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return Response.json({ private: true }); });
  await assert.rejects(cloneRepository('https://github.com/owner/repo', 'analysis_127_test', { basePath: temporary(t) }), /Only public/);
  assert.equal(calls, 1);
});
test('deadline aborts a stalled download and returns an explicit partial snapshot', async (t) => {
  mockGithub(t, [blob('stall')]);
  const original = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (!url.includes('raw.githubusercontent')) return original(url, options);
    return new Promise((resolve, reject) => {
      // Keep the event loop alive while testing AbortSignal.timeout's unref timer.
      const timer = setTimeout(resolve, 2000);
      const abort = () => { clearTimeout(timer); reject(new Error('aborted')); };
      if (options.signal.aborted) abort();
      else options.signal.addEventListener('abort', abort, { once: true });
    });
  });
  const { snapshot } = await cloneRepository('https://github.com/owner/repo', 'analysis_128_test', { basePath: temporary(t), limits: { timeoutMs: 50 } });
  assert.equal(snapshot.partial, true);
  assert.match(snapshot.skipped[0].reason, /deadline/);
});

test('pull request comparison validates repository identity and bounds changed files and patches', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(String(url));
    if (String(url).endsWith('/pulls/42')) return Response.json({
      title: 'Improve feature', base: { sha: revision, repo: { private: false, full_name: 'owner/repo' } },
      head: { sha: 'c'.repeat(40) },
    });
    if (String(url).endsWith('/pulls/42/files?per_page=100&page=1')) return Response.json([
      { filename: 'src/feature.ts', status: 'modified', additions: 3, deletions: 1, changes: 4, patch: '@@ -1 +1,3 @@\n+value' },
      { filename: 'src/new.ts', status: 'added', additions: 2, deletions: 0, changes: 2 },
    ]);
    throw new Error(`Unexpected URL ${url}`);
  });
  const result = await fetchPublicPullRequestDiff('https://github.com/owner/repo/pull/42', 'owner/repo');
  assert.equal(result.number, 42);
  assert.equal(result.baseSha, revision);
  assert.equal(result.files.length, 2);
  assert.equal(result.files[0].patch.includes('value'), true);
  await assert.rejects(fetchPublicPullRequestDiff('https://github.com/other/repo/pull/42', 'owner/repo'), /different repository/);
  await assert.rejects(fetchPublicPullRequestDiff('https://github.com.evil/owner/repo/pull/42', 'owner/repo'), /Only HTTPS GitHub/);
  assert.equal(calls.length, 2);
});
