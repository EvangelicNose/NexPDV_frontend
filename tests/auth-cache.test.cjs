const { test, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
global.window = dom.window; global.document = dom.window.document;
Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
for (const name of ['HTMLElement', 'Event', 'CustomEvent', 'MutationObserver']) global[name] = dom.window[name];
global.IS_REACT_ACT_ENVIRONMENT = true;
after(() => dom.window.close());

const React = require('react');
const { render, cleanup, act } = require('@testing-library/react');
const { QueryClient, QueryClientProvider } = require('@tanstack/react-query');
const clients = [];
// gcTime: Infinity schedules no garbage-collection timers, so the process can exit.
afterEach(() => { cleanup(); for (const client of clients.splice(0)) client.clear(); });

const EVENT = 'nexpdv:auth-session-changed';
const owner = {
  accessToken: 'token-a', user: { id: 'user-a', name: 'Ana', email: 'ana@a.com' },
  company: { id: 'company-a', tradeName: 'A' }, establishments: [{ id: 'unit-1', name: 'Matriz' }, { id: 'unit-2', name: 'Filial' }],
  activeEstablishmentId: 'unit-1', role: 'COMPANY_OWNER', permissions: [],
};
// Fake lib/api: saveSession dispatches the change event synchronously, as the real one does.
let stored = null;
const api = {
  AUTH_SESSION_CHANGED_EVENT: EVENT,
  readSession: () => stored,
  saveSession: (session) => { stored = session; window.dispatchEvent(new CustomEvent(EVENT, { detail: session })); },
  restoreSession: async () => stored,
  readPlatformAdminSession: () => null, savePlatformAdminSession: () => {},
  readDefaultEstablishment: () => null, saveDefaultEstablishment: () => {},
  apiRequest: async () => undefined, loginRequest: async () => stored,
};
const load = (file, requireMap) => {
  const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/features/auth', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', source)(mod, mod.exports, (name) => requireMap(name) ?? require(name));
  return mod.exports;
};
const authContext = load('auth-context.ts', () => undefined);
const { AuthProvider } = load('AuthContext.tsx', (name) => (name.endsWith('lib/api') ? api : name === './auth-context' ? authContext : undefined));

function mount() {
  stored = owner;
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  clients.push(client);
  client.setQueryData(['team-members', ''], [{ id: 'member-of-company-a' }]);
  client.setQueryData(['orders', 'unit-1'], [{ id: 'order-1' }]);
  render(React.createElement(QueryClientProvider, { client }, React.createElement(AuthProvider, null, 'app')));
  return client;
}

test('clears cached data when another user of another company signs in', () => {
  const client = mount();
  act(() => api.saveSession({ ...owner, user: { ...owner.user, id: 'user-b' }, company: { id: 'company-b', tradeName: 'B' } }));
  assert.equal(client.getQueryData(['team-members', '']), undefined);
  assert.equal(client.getQueryData(['orders', 'unit-1']), undefined);
});

test('clears cached data on logout or failed refresh', () => {
  const client = mount();
  act(() => api.saveSession(null));
  assert.equal(client.getQueryData(['team-members', '']), undefined);
});

test('clears cached data when entering and leaving impersonation', () => {
  const client = mount();
  const admin = { ...owner, user: { ...owner.user, id: 'admin' }, company: null, role: 'PLATFORM_ADMIN' };
  act(() => api.saveSession(admin));
  client.setQueryData(['admin-companies'], [{ id: 'company-a' }]);
  act(() => api.saveSession({ ...owner, impersonation: { active: true, platformAdminUserId: 'admin' } }));
  assert.equal(client.getQueryData(['admin-companies']), undefined);
});

test('keeps cached data when only the establishment or the access token changes', () => {
  const client = mount();
  act(() => api.saveSession({ ...owner, activeEstablishmentId: 'unit-2' }));
  act(() => api.saveSession({ ...owner, activeEstablishmentId: 'unit-2', accessToken: 'token-renewed' }));
  assert.deepEqual(client.getQueryData(['team-members', '']), [{ id: 'member-of-company-a' }]);
});
