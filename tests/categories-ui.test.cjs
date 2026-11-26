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
function harness(permissions = ['product.create', 'product.update', 'product.delete']) {
  let records = [{ id: 'a', name: 'Bebidas', active: true, sortOrder: 0 }, { id: 'b', name: 'Doces', active: true, sortOrder: 0 }];
  const calls = []; const state = { deleteError: false };
  const api = {
    listCategories: async () => [...records].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    listProducts: async () => [{ category: { id: 'a' } }],
    createCategory: async input => { calls.push(['create', input]); records.push({ ...input, id: 'c', active: true }); },
    updateCategory: async (id, input) => { calls.push(['update', id, input]); records = records.map(row => row.id === id ? { ...row, ...input } : row); },
    deleteCategory: async id => { calls.push(['delete', id]); if (state.deleteError) throw new Error('A categoria possui produtos e não pode ser excluída'); records = records.filter(row => row.id !== id); },
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, '../src/pages/catalog/CategoriesPage.tsx'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, { exports, Error, require: name => {
    if (name.endsWith('catalog.api')) return api;
    if (name.endsWith('catalog-local')) return { catalogScope: () => 'company-a', expireLocalCatalog: async () => {} };
    if (name.endsWith('auth-context')) return { useAuth: () => ({ session: { company: { id: 'company-a' }, permissions } }) };
    if (name.endsWith('lib/api')) return { ApiError: class extends Error {} };
    if (name.includes('/components/')) return componentRequire(require('node:path').join(__dirname, '../src/pages/catalog/CategoriesPage.tsx'), name);
    return require(name);
  } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }); clients.push(client);
  render(React.createElement(QueryClientProvider, { client }, React.createElement(exports.CategoriesPage)));
  return { calls, state, user: userEvent.setup() };
}
test('cria, edita e desativa uma categoria pela tela', async () => {
  const h = harness(); await screen.findByText('Bebidas');
  await h.user.click(screen.getByRole('button', { name: 'Nova categoria' }));
  await h.user.type(screen.getByLabelText('Nome'), 'Salgados');
  await h.user.click(screen.getByRole('button', { name: 'Salvar categoria' }));
  await screen.findByText('Salgados'); assert.equal(h.calls[0][1].companyId, 'company-a');
  const row = screen.getByText('Salgados').closest('article');
  await h.user.click(within(row).getByRole('button', { name: 'Editar' }));
  await h.user.clear(screen.getByLabelText('Nome')); await h.user.type(screen.getByLabelText('Nome'), 'Lanches');
  await h.user.click(screen.getByRole('button', { name: 'Salvar categoria' }));
  await screen.findByText('Lanches');
  await h.user.click(within(screen.getByText('Lanches').closest('article')).getByRole('button', { name: 'Desativar' }));
  await screen.findByText('Inativa');
});
test('confirma exclusão, mostra bloqueio do servidor e permite tentar novamente', async () => {
  const h = harness(); await screen.findByText('Bebidas'); h.state.deleteError = true;
  await h.user.click(within(screen.getByText('Bebidas').closest('article')).getByRole('button', { name: 'Excluir' }));
  assert.equal(h.calls.length, 0);
  await h.user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }));
  await screen.findByRole('alert'); assert.match(screen.getByRole('alert').textContent, /possui produtos/);
  await waitFor(() => assert.equal(screen.getByRole('button', { name: 'Confirmar exclusão' }).disabled, false));
  h.state.deleteError = false;
  await h.user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }));
  await waitFor(() => assert.equal(screen.queryByText('Bebidas'), null));
});
test('reordena categorias mesmo quando possuem a mesma ordem', async () => {
  const h = harness(); await screen.findByText('Doces');
  await h.user.click(screen.getByRole('button', { name: 'Mover Doces para cima' }));
  await screen.findByText('Ordem atualizada.');
  assert.equal(document.querySelector('article strong').textContent, 'Doces');
  assert.ok(h.calls.some(call => call[1] === 'a' && call[2].sortOrder === 1));
});
test('oculta ações sem permissão', async () => {
  harness([]); await screen.findByText('Bebidas');
  assert.equal(screen.queryByRole('button', { name: 'Nova categoria' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Editar' }), null);
  assert.equal(screen.queryByRole('button', { name: 'Excluir' }), null);
});
