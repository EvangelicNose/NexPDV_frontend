const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/lib/api.ts'), 'utf8').replace('import.meta.env.VITE_API_URL', 'undefined'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const profile = {
  user: { id: 'user', name: 'Usuário', email: 'user@example.com' },
  company: { id: 'company', tradeName: 'Loja' }, role: 'COMPANY_OWNER',
  establishments: [{ id: 'unit', name: 'Unidade' }], permissions: ['report.read'],
};
const storage = () => {
  const items = new Map();
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
};
const response = (status, data) => ({ ok: status >= 200 && status < 300, status, json: async () => ({ data }) });
function tab(fetch, localStorage = storage()) {
  const exports = {};
  const sessionStorage = storage();
  const events = [];
  vm.runInNewContext(source, {
    exports, sessionStorage, localStorage, fetch, navigator: {}, Headers,
    window: { dispatchEvent: event => events.push(event) },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
  });
  return { ...exports, sessionStorage, events };
}

test('restores the session in a new tab using only the persistent cookie', async () => {
  let cookie = false;
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/login')) { cookie = true; return response(200, { ...profile, accessToken: 'old-access' }); }
    if (url.endsWith('/refresh')) return response(cookie ? 200 : 401, { accessToken: 'renewed-access' });
    if (url.endsWith('/me')) return response(200, profile);
    throw new Error(`Unexpected request: ${url}`);
  };
  const firstTab = tab(fetch);
  await firstTab.loginRequest({ email: 'user@example.com', password: 'password' });
  const reopened = tab(fetch);
  assert.equal(reopened.readSession(), null);
  const restored = await reopened.restoreSession();
  assert.equal(restored.accessToken, 'renewed-access');
  assert.equal(restored.user.id, 'user');
  assert.equal(restored.permissions[0], 'report.read');
  assert.equal(reopened.readSession().accessToken, 'renewed-access');
  assert.equal(calls[1].init.credentials, 'include');
  assert.equal(calls[2].init.headers.Authorization, 'Bearer renewed-access');
  assert.equal(reopened.sessionStorage.getItem('nexpdv.session').includes('refreshToken'), false);
});

test('deduplicates concurrent restoration attempts, including StrictMode initialization', async () => {
  let refreshes = 0;
  const h = tab(async url => {
    if (url.endsWith('/refresh')) { refreshes += 1; return response(200, { accessToken: 'access' }); }
    return response(200, profile);
  });
  await Promise.all([h.restoreSession(), h.restoreSession()]);
  assert.equal(refreshes, 1);
});

test('returns an unauthenticated session when the cookie is missing or expired', async () => {
  let calls = 0;
  const h = tab(async () => { calls += 1; return response(401); });
  assert.equal(await h.restoreSession(), null);
  assert.equal(h.readSession(), null);
  assert.equal(calls, 1);
});

test('restores the default establishment and impersonation metadata', async () => {
  const local = storage();
  local.setItem('nexpdv.default-establishment:user:company', 'unit');
  const h = tab(async url => url.endsWith('/refresh')
    ? response(200, { accessToken: 'access', impersonation: { active: true, platformAdminUserId: 'admin' } })
    : response(200, profile), local);
  const restored = await h.restoreSession();
  assert.equal(restored.activeEstablishmentId, 'unit');
  assert.equal(restored.impersonation.platformAdminUserId, 'admin');
});

test('continues renewing expired access tokens and retrying the original request', async () => {
  let attempts = 0;
  const h = tab(async (url, init) => {
    if (url.endsWith('/refresh')) return response(200, { accessToken: 'renewed' });
    attempts += 1;
    if (attempts === 1) return response(401);
    assert.equal(init.headers.get('Authorization'), 'Bearer renewed');
    return response(200, { success: true });
  });
  h.saveSession({ ...profile, accessToken: 'expired' });
  assert.equal((await h.apiRequest('/v1/example')).success, true);
  assert.equal(attempts, 2);
});

test('does not restore a profile rejected by the backend', async () => {
  const h = tab(async url => url.endsWith('/refresh') ? response(200, { accessToken: 'access' }) : response(401));
  assert.equal(await h.restoreSession(), null);
  assert.equal(h.readSession(), null);
});

test('uses the restored admin token when the previous tab session has no admin profile', async () => {
  const h = tab(async (_url, init) => {
    assert.equal(init.headers.get('Authorization'), 'Bearer admin-token');
    return response(200, { ...profile, role: 'PLATFORM_ADMIN' });
  });
  h.saveSession({ ...profile, accessToken: 'impersonation-token' });
  const admin = await h.apiRequest('/v1/auth/me', { headers: { Authorization: 'Bearer admin-token' } });
  assert.equal(admin.role, 'PLATFORM_ADMIN');
});
