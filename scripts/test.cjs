const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
const output = mkdtempSync(join(tmpdir(), 'devlaunch-tests-'));
try {
  const compile = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--project', 'tests/tsconfig.json', '--outDir', output], { stdio: 'inherit' });
  if (compile.status !== 0) process.exitCode = compile.status || 1;
  else {
    for (const file of ['tests/snapshot.test.cjs', 'tests/architecture.test.cjs', 'tests/architecture-jobs.test.cjs']) {
      const run = spawnSync(process.execPath, [file], {
        stdio: 'inherit', env: { ...process.env, TEST_OUTPUT: output, NODE_PATH: join(process.cwd(), 'node_modules') },
      });
      if (run.status !== 0) process.exitCode = run.status ?? 1;
    }
  }
} finally { rmSync(output, { recursive: true, force: true }); }
