const assert = require('node:assert/strict');
const { writeFileSync, mkdirSync } = require('node:fs');
const { dirname } = require('node:path');

async function main() {
  const args = process.argv.slice(2);
  const argument = (name, fallback) => { const index = args.indexOf(name); return index < 0 ? fallback : args[index + 1]; };
  const base = new URL(argument('--base-url', 'http://127.0.0.1:3102'));
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Smoke tests may target only a local server');
  const started = performance.now();
  const request = async (path, options = {}) => {
    const response = await fetch(new URL(path, base), { ...options, signal: AbortSignal.timeout(150000) });
    assert.ok(response.ok, `HTTP ${response.status} for ${path.split('?')[0]}`);
    return response;
  };
  assert.match(await (await request('/')).text(), /<html/i);
  let id = argument('--analysis-id');
  let analysis;
  if (!id) {
    // Only this public demo repository is sent to GitHub; no AI provider is called.
    const response = await request('/api/v1/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: 'https://github.com/octocat/Hello-World' }) });
    const events = (await response.text()).trim().split('\n').map((line) => JSON.parse(line));
    assert.ok(!events.some((event) => event.type === 'error'), 'Repository ingestion reported an error');
    analysis = events.find((event) => event.type === 'result')?.data;
    assert.ok(analysis?.analysisId && analysis.snapshot?.revision, 'No pinned analysis returned');
    id = analysis.analysisId;
  }
  analysis = await (await request(`/api/v1/analysis/${id}`)).json();
  assert.equal(analysis.repository.fullName, 'octocat/Hello-World');
  assert.match(analysis.snapshot.revision, /^[a-f0-9]{40}$/);
  const first = analysis.snapshot.files[0];
  assert.ok(first, 'Repository snapshot has no downloaded files');
  const source = await (await request(`/api/v1/analysis/${id}/file?path=${encodeURIComponent(first.path)}&revision=${analysis.snapshot.revision}`)).json();
  assert.equal(typeof source.content, 'string');
  const graphPath = `/api/v1/analysis/${id}/architecture?revision=${analysis.snapshot.revision}`;
  let job = await (await request(graphPath, { method: 'POST' })).json();
  const deadline = Date.now() + 60000;
  while (['queued', 'running'].includes(job.status) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    job = await (await request(graphPath)).json();
  }
  assert.ok(['ready', 'partial'].includes(job.status), `Architecture worker did not finish: ${job.status}`);
  assert.ok(job.graph, 'Architecture worker returned no graph');
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), passed: true, analysisId: id, repository: analysis.repository.fullName, revision: analysis.snapshot.revision, snapshotFiles: analysis.snapshot.files.length, snapshotPartial: analysis.snapshot.partial, architectureStatus: job.graph.status, durationMs: Number((performance.now() - started).toFixed(3)), aiProviderCalls: 0 };
  const output = argument('--output');
  if (output) { mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, JSON.stringify(report, null, 2) + '\n'); }
  console.log(JSON.stringify(report, null, 2));
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
