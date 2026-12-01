const { test } = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { computeRepositoryHealth } = require(join(process.env.TEST_OUTPUT, 'lib/repository-health.js'));
const file = (path) => ({ name: path.split('/').at(-1), path, type: 'file' });
const folder = (name, path) => ({ name, path: path || name, type: 'folder', children: [] });

test('health score normalizes only applicable checks and explains documentation points', () => {
  const result = computeRepositoryHealth([file('README.md')], '# Demo\n## Setup\n## Usage', []);
  assert.equal(result.healthChecks.find((check) => check.id === 'documentation').points, 25);
  assert.equal(result.healthChecks.find((check) => check.id === 'lockfile').status, 'not-applicable');
  assert.equal(result.healthChecks.find((check) => check.id === 'structure').status, 'not-applicable');
  assert.equal(result.insights.health, Math.round(25 / 85 * 100));
});

test('test filenames provide presence points, not execution or coverage guarantees', () => {
  const result = computeRepositoryHealth([file('auth.test.ts')], '', []);
  const check = result.healthChecks.find((check) => check.id === 'tests');
  assert.equal(check.points, 25);
  assert.match(check.impact, /does not execute tests/);
});

test('an unrelated file does not change test points at the old size cutoff', () => {
  const files = [file('package.json'), ...Array.from({length: 23}, (_, i) => file(i + '.txt'))];
  for (const tree of [files, [...files, file('another.txt')]]) {
    assert.equal(computeRepositoryHealth(tree, '', []).healthChecks.find(c => c.id === 'tests').points, 0);
  }
});

test('multi-language test conventions and tests directory are recognized', () => {
  const pythonResult = computeRepositoryHealth([file('tests/test_calculator.py')], '', []);
  assert.equal(pythonResult.healthChecks.find((c) => c.id === 'tests').points, 25);

  const goResult = computeRepositoryHealth([file('math/sum_test.go')], '', []);
  assert.equal(goResult.healthChecks.find((c) => c.id === 'tests').points, 25);

  const jestConfigOnly = computeRepositoryHealth([file('package.json'), file('jest.config.js')], '', []);
  assert.equal(jestConfigOnly.healthChecks.find((c) => c.id === 'tests').points, 15);
});

test('development tooling and organized structure receive fair baseline credit', () => {
  const files = [
    file('package.json'),
    file('package-lock.json'),
    file('README.md'),
    file('eslint.config.mjs'),
    file('src/index.ts'),
    file('src/app.ts'),
    file('src/utils.ts'),
    file('src/components/button.tsx'),
    file('src/components/card.tsx'),
    file('src/styles/theme.css'),
  ];
  const structure = [
    folder('src', 'src'),
    ...files,
  ];
  const readme = '# App\n\nQuickstart guide:\n```bash\nnpm install\nnpm run dev\n```\n\n## Overview\nCore features.';
  const result = computeRepositoryHealth(structure, readme, ['src/index.ts']);

  assert.equal(result.healthChecks.find((c) => c.id === 'documentation').points, 25);
  assert.equal(result.healthChecks.find((c) => c.id === 'lockfile').points, 10);
  assert.equal(result.healthChecks.find((c) => c.id === 'ci').points, 5);
  assert.equal(result.healthChecks.find((c) => c.id === 'structure').points, 5); // organized src structure
  assert.equal(result.healthChecks.find((c) => c.id === 'entry-points').points, 10);
  assert.equal(result.insights.health, 55);
});

test('workflow evidence distinguishes configuration, test command and outcome', () => {
  const { testWorkflowPaths } = require(join(process.env.TEST_OUTPUT, 'services/workflow-tests.js'));
  const path = '.github/workflows/check.yml';
  const tree = [file(path), file('tests/README.md')];
  for (const [step, points] of [['run: npm test', 15], ['run: echo npm test', 10], ['name: npm test', 10]]) {
    const workflows = testWorkflowPaths([{path, content: 'jobs:\n  ci:\n    steps:\n      - ' + step}]);
    const {healthChecks} = computeRepositoryHealth(tree, '', [], workflows);
    assert.equal(healthChecks.find(c => c.id === 'ci').points, points);
    assert.equal(healthChecks.find(c => c.id === 'tests').points, 0);
  }
});
