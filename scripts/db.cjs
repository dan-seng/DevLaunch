const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const output = mkdtempSync(path.join(tmpdir(), 'devlaunch-db-'));
const root = path.resolve(__dirname, '..');
try {
  const compile = spawnSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.db.json', '--outDir', output], { cwd: root, stdio: 'inherit' });
  if (compile.status !== 0) process.exitCode = compile.status || 1;
  else {
    const args = process.argv.slice(2);
    const test = args[0] === 'test';
    const result = spawnSync(process.execPath, ['--conditions=react-server', ...(test ? ['--test', path.join(output, 'tests/db/foundation.test.js')] : [path.join(output, 'scripts/db-cli.js'), ...args])], {
      cwd: root, stdio: 'inherit', env: { ...process.env, NODE_PATH: path.join(root, 'node_modules') },
    });
    process.exitCode = result.status || (result.error ? 1 : 0);
  }
} finally { rmSync(output, { recursive: true, force: true }); }
