const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const net = require('node:net');

async function check(configuration, expectedCode, expectedStatus) {
  const reservation = net.createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, ...configuration }, stdio: 'ignore',
  });
  const exited = once(child, 'exit');
  try {
    let response;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error('Production server exited before readiness check');
      try { response = await fetch(`http://127.0.0.1:${port}/api/ready`, { signal: AbortSignal.timeout(10000) }); break; }
      catch { await new Promise((resolve) => setTimeout(resolve, 100)); }
    }
    assert.ok(response, 'Production server did not start');
    assert.equal(response.status, expectedStatus);
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.deepEqual(await response.json(), { ready: expectedStatus === 200, code: expectedCode });
    console.log(`HTTP readiness: ${expectedCode} (${expectedStatus})`);
  } finally {
    child.kill('SIGTERM');
    const force = setTimeout(() => child.kill('SIGKILL'), 5000);
    await exited;
    clearTimeout(force);
  }
}

async function main() {
  assert.ok(process.env.MONGODB_URI && process.env.MONGODB_DATABASE, 'Provide a migrated local database configuration');
  const configured = { MONGODB_URI: process.env.MONGODB_URI, MONGODB_DATABASE: process.env.MONGODB_DATABASE };
  await check({ MONGODB_URI: '', MONGODB_DATABASE: '' }, 'database_unavailable', 503);
  await check({ ...configured, MONGODB_URI: 'mongodb://127.0.0.1:1/?directConnection=true' }, 'database_unavailable', 503);
  await check(configured, 'ready', 200);
  await check(configured, 'ready', 200);
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
