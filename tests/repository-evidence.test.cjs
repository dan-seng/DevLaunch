const { test } = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { RepositoryIndexService } = require(join(process.env.TEST_OUTPUT, 'services/repositoryIndex.service.js'));
const { isRepositoryEvidencePath } = require(join(process.env.TEST_OUTPUT, 'lib/repository-evidence.js'));

test('AI evidence excludes lockfiles, generated builds, saved browser assets and binaries', () => {
  for (const path of ['package-lock.json', 'packages/app/pnpm-lock.yaml', 'src/assets/images/portfolio_files/main.jsx', '.next/server/app.js', 'node_modules/react/index.js', 'dist/app.js', 'bundle.min.js', 'app.js.map', 'photo.png']) {
    assert.equal(isRepositoryEvidencePath(path), false, path);
  }
  for (const path of ['src/main.jsx', 'src/App.jsx', 'package.json', 'README.md', 'tests/auth.test.ts', 'src/build-project.ts']) {
    assert.equal(isRepositoryEvidencePath(path), true, path);
  }
});

test('retrieval cites real source instead of copied entry points or dependency lockfiles', () => {
  const index = new RepositoryIndexService();
  index.buildIndex('test', [
    { path: 'src/main.jsx', content: 'import App from "./App.jsx"; createRoot(root).render(<App />);' },
    { path: 'src/App.jsx', content: 'export default function App() { return <Projects />; }' },
    { path: 'package-lock.json', content: 'main App createRoot Projects '.repeat(100) },
    { path: 'src/assets/images/portfolio_files/main.jsx', content: 'main App createRoot Projects '.repeat(100) },
    { path: 'src/data.bin', content: 'main\0App' },
  ]);
  const results = index.query('test', 'How does main.jsx render App?', { preferredPaths: ['package-lock.json'], limit: 12 });
  assert.ok(results.length > 0);
  assert.ok(results.every(({ path }) => ['src/main.jsx', 'src/App.jsx'].includes(path)));
  assert.ok(results.some(({ path }) => path === 'src/main.jsx'));
  index.deleteIndex('test');
  assert.deepEqual(index.query('test', 'App'), []);
});
