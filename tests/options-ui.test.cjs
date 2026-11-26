const { componentRequire } = require('./helpers/load-component.cjs');
const { test, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
global.window = dom.window; global.document = dom.window.document;
Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
for (const name of ['HTMLElement', 'Event', 'MutationObserver']) global[name] = dom.window[name];
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { render, screen, cleanup, waitFor, within } = require('@testing-library/react');
const userEvent = require('@testing-library/user-event').default;
const { QueryClient, QueryClientProvider } = require('@tanstack/react-query');
const clients = [];
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); });
after(() => dom.window.close());
class ApiError extends Error {}
function harness(permissions = ['product.create', 'product.update']) {
  let records = [{ id: 'g', name: 'Molhos', required: false, active: true, minSelections: 0, maxSelections: 2, options: [] }];
  const calls = []; const state = { error: false };
  const api = {
    listOptionGroups: async includeInactive => { assert.equal(includeInactive, true); return records.map(row => ({ ...row, options: [...row.options] })); },
    createOptionGroup: async input => { calls.push(['createGroup', input]); records.push({ ...input, id: 'new', options: [] }); },
    updateOptionGroup: async (id, input) => { calls.push(['updateGroup', id, input]); records = records.map(row => row.id === id ? { ...row, ...input } : row); },
    createOption: async (id, input) => { if (state.error) throw new ApiError('Falha ao salvar adicional'); calls.push(['createOption', id, input]); records.find(row => row.id === id).options.push({ ...input, id: 'o' }); },
    updateOption: async (id, optionId, input) => { calls.push(['updateOption', id, optionId, input]); const group = records.find(row => row.id === id); group.options = group.options.map(row => row.id === optionId ? { ...row, ...input } : row); },
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, '../src/pages/catalog/OptionGroupsPage.tsx'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, { exports, require: name => {
    if (name.endsWith('catalog.api')) return api;
    if (name.endsWith('catalog-local')) return { catalogScope: () => 'company-a', expireLocalCatalog: async () => {} };
    if (name.endsWith('auth-context')) return { useAuth: () => ({ session: { company: { id: 'company-a' }, permissions } }) };
    if (name.endsWith('lib/api')) return { ApiError };
    if (name.includes('/components/')) return componentRequire(require('node:path').join(__dirname, '../src/pages/catalog/OptionGroupsPage.tsx'), name);
    return require(name);
  } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }); clients.push(client);
  render(React.createElement(QueryClientProvider, { client }, React.createElement(exports.OptionGroupsPage)));
  return { calls, state, user: userEvent.setup() };
}
test('cria grupo, valida limites e permite desativar e reativar', async () => {
  const h = harness(); await screen.findByText('Molhos');
  await h.user.click(screen.getByRole('button', { name: 'Novo grupo' }));
  await h.user.type(screen.getByLabelText('Nome'), 'Queijos');
  await h.user.clear(screen.getByLabelText('Mínimo de seleções')); await h.user.type(screen.getByLabelText('Mínimo de seleções'), '2');
  await h.user.click(screen.getByRole('button', { name: 'Salvar' })); await screen.findByRole('alert'); assert.equal(h.calls.length, 0);
  await h.user.clear(screen.getByLabelText('Máximo de seleções')); await h.user.type(screen.getByLabelText('Máximo de seleções'), '3');
  await h.user.click(screen.getByRole('button', { name: 'Salvar' })); await screen.findByText('Queijos');
  assert.equal(h.calls[0][1].companyId, 'company-a');
  const row = screen.getByText('Queijos').closest('article');
  await h.user.click(within(row).getByRole('button', { name: 'Desativar grupo' })); assert.equal(h.calls.length, 1);
  await h.user.click(screen.getByRole('button', { name: 'Confirmar desativação' }));
  await within(row).findByRole('button', { name: 'Ativar grupo' });
  await waitFor(() => assert.equal(within(row).getByRole('button', { name: 'Ativar grupo' }).disabled, false));
  await h.user.click(within(row).getByRole('button', { name: 'Ativar grupo' })); await within(row).findByText('Ativo');
});
test('cria e edita adicional com preço decimal e mantém formulário após falha', async () => {
  const h = harness(); await screen.findByText('Molhos');
  await h.user.click(screen.getByRole('button', { name: 'Novo adicional' }));
  await h.user.type(screen.getByLabelText('Nome'), 'Barbecue');
  await h.user.clear(screen.getByLabelText('Preço adicional (R$)')); await h.user.type(screen.getByLabelText('Preço adicional (R$)'), '2,50');
  h.state.error = true; await h.user.click(screen.getByRole('button', { name: 'Salvar' })); await screen.findByText('Falha ao salvar adicional');
  assert.equal(screen.getByLabelText('Nome').value, 'Barbecue');
  await waitFor(() => assert.equal(screen.getByRole('button', { name: 'Salvar' }).disabled, false));
  h.state.error = false; await h.user.click(screen.getByRole('button', { name: 'Salvar' })); await screen.findByText('Barbecue');
  assert.equal(h.calls[0][2].price, '2.50');
  await h.user.click(screen.getByRole('button', { name: 'Editar Barbecue' }));
  await h.user.clear(screen.getByLabelText('Ordem de exibição')); await h.user.type(screen.getByLabelText('Ordem de exibição'), '5');
  await h.user.click(screen.getByRole('button', { name: 'Salvar' })); await screen.findByText('Ativo · Ordem 5');
});
test('consulta sem permissão não permite alterações', async () => {
  harness([]); await screen.findByText('Molhos');
  assert.equal(screen.queryByRole('button', { name: 'Novo grupo' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Editar grupo' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Novo adicional' }), null);
});
