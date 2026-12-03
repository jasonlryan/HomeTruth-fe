const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const accounts = require('../src/utils/localPartnerAccounts.json');

function harness(overrides = {}) {
  const routes = new Map();
  const calls = [];
  const fixture = { password: 'private-fixture-password', staff: Object.fromEntries(accounts.map(a => [a.name, { email: a.email }])) };
  const env = { NODE_ENV: 'development', HOST: '127.0.0.1', PORT: '3032', REACT_APP_LOCAL_DEMO_PORT: '3032', HOMETRUTH_PREVIEW_API_PROXY: 'true', REACT_APP_LOCAL_APPLIANCE_FLOW: 'true', REACT_APP_LOCAL_PARTNER_ROLE_LOGIN: 'true', HOMETRUTH_LOCAL_PARTNER_EVIDENCE_FILE: '/private/fixture', HOMETRUTH_LOCAL_CORE_API_PORT: '8360', ...overrides.env };
  const localRequire = name => {
    if (name === 'node:fs/promises') return { readFile: async () => JSON.stringify(overrides.fixture || fixture) };
    if (name === 'node:module') return { createRequire: () => packageName => packageName === 'http-proxy-middleware' ? { createProxyMiddleware: () => () => {} } : {} };
    if (name === './utils/localPartnerAccounts.json') return accounts;
    throw Error('Unexpected require: ' + name);
  };
  localRequire.resolve = () => '/fixture/react-scripts/package.json';
  const context = { module: { exports: {} }, require: localRequire, process: { env }, AbortSignal,
    fetch: async (url, options) => {
      calls.push({ url, ...options });
      const request = JSON.parse(options.body);
      return { ok: true, json: async () => ({ data: { token: 'session-token', user: { email: request.email, role: 'user', ...overrides.user } } }) };
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/setupProxy.js'), 'utf8'), context);
  context.module.exports({ post: (name, fn) => routes.set(name, fn), use() {} });
  async function login(name, invalid = {}) {
    const headers = { host: '127.0.0.1:3032', origin: 'http://127.0.0.1:3032', 'sec-fetch-site': 'same-origin', [`x-hometruth-local-${name}`]: '1', ...invalid.headers };
    const req = { socket: { remoteAddress: invalid.remoteAddress || '127.0.0.1' }, get: key => headers[key.toLowerCase()], body: { email: 'attacker@example.com', role: 'admin' } };
    const res = { code: 200, headers: {}, set(k, v) { this.headers[k] = v; return this; }, status(c) { this.code = c; return this; }, sendStatus(c) { this.code = c; return this; }, json(body) { this.body = body; return this; } };
    await routes.get(`/_local/${name}-login`)(req, res);
    return res;
  }
  return { routes, calls, login, fixture };
}

test('all four partner roles use fixed fixture identities and the normal password login', async () => {
  const h = harness();
  for (const account of accounts) {
    const result = await h.login(account.name);
    assert.equal(result.code, 200);
    assert.equal(result.headers['Cache-Control'], 'no-store');
    assert.equal(result.body.data.user.email, account.email);
    assert.equal(result.body.data.user.role, 'user');
    assert.equal(h.calls.at(-1).url, 'http://127.0.0.1:8360/api/auth/login');
    assert.deepEqual(JSON.parse(h.calls.at(-1).body), { email: account.email, password: h.fixture.password });
    assert.equal(h.calls.at(-1).redirect, 'error');
  }
});
test('cross-site, remote, wrong-host and missing custom-header requests never read credentials or call login', async () => {
  const h = harness();
  for (const invalid of [{ remoteAddress: '192.0.2.1' }, { headers: { origin: 'https://other.example' } }, { headers: { host: 'other.example:3032' } }, { headers: { 'sec-fetch-site': 'cross-site' } }, { headers: { 'x-hometruth-local-sponsor': undefined } }]) {
    assert.equal((await h.login('sponsor', invalid)).code, 403);
  }
  assert.equal(h.calls.length, 0);
});
test('role helpers are default-off and unavailable outside the configured loopback development server', () => {
  for (const env of [{ REACT_APP_LOCAL_PARTNER_ROLE_LOGIN: 'false' }, { NODE_ENV: 'production' }, { HOST: '0.0.0.0' }, { PORT: '3033' }, { HOMETRUTH_PREVIEW_API_PROXY: 'false' }]) {
    assert.equal(harness({ env }).routes.size, 0);
  }
  const analystOnly = harness({ env: { REACT_APP_LOCAL_PARTNER_ROLE_LOGIN: 'false', REACT_APP_LOCAL_ANALYST_LOGIN: 'true' } });
  assert.deepEqual([...analystOnly.routes.keys()], ['/_local/analyst-login']);
});
test('mismatched fixture email or upstream identity/privilege fails closed', async () => {
  const badFixture = harness({ fixture: { password: 'unused', staff: { sponsor: { email: 'other@example.invalid' } } } });
  assert.equal((await badFixture.login('sponsor')).code, 503);
  assert.equal(badFixture.calls.length, 0);
  for (const user of [{ role: 'admin' }, { email: 'other@example.invalid' }]) {
    assert.equal((await harness({ user }).login('sponsor')).code, 403);
  }
});
