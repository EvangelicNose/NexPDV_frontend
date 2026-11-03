const { test, afterEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const { JSDOM } = require("jsdom");
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost",
});
global.window = dom.window;
global.document = dom.window.document;
Object.defineProperty(global, "navigator", {
  configurable: true,
  value: dom.window.navigator,
});
for (const name of ["HTMLElement", "Event", "MutationObserver"])
  global[name] = dom.window[name];
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require("react");
const { render, screen, cleanup, waitFor } = require("@testing-library/react");
const userEvent = require("@testing-library/user-event").default;
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
const clients = [];
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
});
after(() => dom.window.close());
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function harness(options = {}) {
  const calls = [];
  const state = { scope: "company-a" };
  const api = {
    listCategories: async () => [],
    createProduct: async (input) => {
      calls.push(input);
      if (input.name === options.reject)
        throw new ApiError(409, "SKU já cadastrado");
      if (input.name === options.unknown) throw new Error("Network error");
      return { id: input.name };
    },
  };
  const load = (file) => {
    const exports = {};
    const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    vm.runInNewContext(source, {
      exports,
      Intl,
      Error,
      window: dom.window,
      require: (name) => {
        if (name.endsWith("catalog.api")) return api;
        if (name.endsWith("catalog-local"))
          return { catalogScope: () => state.scope };
        if (name.endsWith("auth-context"))
          return {
            useAuth: () => ({
              session: {
                company: { id: "company-a" },
                permissions: options.permissions ?? ["product.create"],
              },
            }),
          };
        if (name.endsWith("lib/api")) return { ApiError };
        if (name === "react-router-dom")
          return {
            Link: ({ to, children, ...props }) =>
              React.createElement("a", { href: to, ...props }, children),
          };
        if (name.startsWith("."))
          return load(path.resolve(path.dirname(file), name + ".ts"));
        return require(name);
      },
    });
    return exports;
  };
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  clients.push(client);
  render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        load(
          path.join(__dirname, "../src/pages/catalog/ImportProductsPage.tsx"),
        ).ImportProductsPage,
      ),
    ),
  );
  const user = userEvent.setup();
  return {
    calls,
    state,
    user,
    upload: async (content) => {
      const file = new dom.window.File([content], "produtos.csv", {
        type: "text/csv",
      });
      file.text = async () => content;
      await waitFor(() =>
        assert.equal(screen.getByLabelText("Arquivo CSV").disabled, false),
      );
      await user.upload(screen.getByLabelText("Arquivo CSV"), file);
    },
  };
}
test("prévia valida todas as linhas antes de cadastrar e bloqueia arquivo com erros", async () => {
  const h = harness();
  await h.upload("nome;preco\nBolo;10\nSuco;-1");
  await screen.findByText(/Corrija as linhas/);
  assert.equal(h.calls.length, 0);
  assert.equal(
    screen.getByRole("button", { name: "Importar 2 produtos" }).disabled,
    true,
  );
});
test("importa apenas após confirmação e relata sucesso parcial por linha sem reenviar sucessos", async () => {
  const h = harness({ reject: "Suco" });
  await h.upload("nome;preco;sku\nBolo;10;001\nSuco;5;002\nPao;3;003");
  await screen.findByText("Bolo");
  assert.equal(h.calls.length, 0);
  await h.user.click(
    screen.getByRole("button", { name: "Importar 3 produtos" }),
  );
  await screen.findByText(
    "Importação concluída. Confira o resultado de cada linha.",
  );
  assert.equal(h.calls.length, 3);
  assert.equal(h.calls[0].sku, "001");
  assert.equal(h.calls[0].companyId, "company-a");
  assert.ok(screen.getByText("SKU já cadastrado"));
  await waitFor(() =>
    assert.equal(
      screen.getByRole("button", { name: "Continuar 0 pendentes" }).disabled,
      true,
    ),
  );
});
test("interrompe em resultado incerto e impede repetição automática", async () => {
  const h = harness({ unknown: "Bolo" });
  await h.upload("nome;preco\nBolo;10\nSuco;5");
  await screen.findByText("Bolo");
  await h.user.click(
    screen.getByRole("button", { name: "Importar 2 produtos" }),
  );
  await screen.findByText(
    "Importação interrompida. Confira o resultado de cada linha.",
  );
  assert.equal(h.calls.length, 1);
  assert.equal(
    screen.getByRole("button", { name: "Continuar 1 pendentes" }).disabled,
    true,
  );
});
test("bloqueia importação sem permissão", async () => {
  harness({ permissions: [] });
  await screen.findByRole("alert");
  assert.equal(screen.queryByLabelText("Arquivo CSV"), null);
});
