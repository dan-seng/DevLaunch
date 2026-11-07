const { test } = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { requestErrorMessage } = require(join(process.env.TEST_OUTPUT, 'lib/request-error.js'));

test('request failures offer actionable recovery messages', () => {
  for (const [input, expected] of [
    ['fetch failed', /network access/], ['RESOURCE_EXHAUSTED', /quota/],
    ['API_KEY_INVALID', /Settings/], ['Analysis session expired or not found', /new scan/],
    ['GitHub API error: 404', /owner and repository/], ['GitHub API error: 403', /GitHub token/],
    ['The operation timed out', /retry/],
  ]) assert.match(requestErrorMessage(new Error(input)), expected);
  assert.equal(requestErrorMessage(null, 'Try again'), 'Try again');
});
