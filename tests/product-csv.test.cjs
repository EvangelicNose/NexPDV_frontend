const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const exportsCsv = {};
vm.runInNewContext(
  ts.transpileModule(
    fs.readFileSync(
      path.join(__dirname, "../src/features/catalog/product-csv.ts"),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText,
  { exports: exportsCsv },
);
const { parseProductCsv, PRODUCT_CSV_TEMPLATE } = exportsCsv;
const categories = [
  { id: "drinks", name: "Bebidas", active: true },
  { id: "old", name: "Antigos", active: false },
];
test("CSV modelo aceita BOM, decimal brasileiro e preserva códigos com zeros à esquerda", () => {
  const rows = parseProductCsv(PRODUCT_CSV_TEMPLATE, categories);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].errors.length, 0);
  assert.equal(rows[0].input.basePrice, 19.9);
  assert.equal(rows[0].input.barcode, "0012345678901");
  assert.equal(rows[0].input.costPrice, 10);
  assert.equal(rows[0].input.trackInventory, false);
});
test("CSV interpreta delimitadores, aspas escapadas e descrição com quebra de linha", () => {
  const rows = parseProductCsv(
    'nome,preco,descricao,categoria\r\n"Suco, natural",12.50,"Copo ""grande""\nGelado",bebidas\r\nBolo,3.25,Caseiro,\r\n',
    categories,
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].errors.length, 0);
  assert.equal(rows[0].input.name, "Suco, natural");
  assert.equal(rows[0].input.description, 'Copo "grande"\nGelado');
  assert.equal(rows[0].input.categoryId, "drinks");
  assert.equal(rows[1].line, 4);
});
test("CSV rejeita cabeçalhos inválidos, arquivo vazio e aspas malformadas", () => {
  for (const source of [
    "",
    "nome;preco",
    "nome;preco;preco\nBolo;1;2",
    "nome;valor\nBolo;2",
    "nome;preco;outra\nBolo;2;x",
    'nome;preco\n"Bolo;2',
    'nome;preco\n"Bolo"x;2',
  ])
    assert.throws(() => parseProductCsv(source, []));
});
test("CSV apresenta erros por linha para preços, booleanos, categoria e duplicatas", () => {
  const rows = parseProductCsv(
    "nome;preco;sku;codigo_barras;categoria;ativo;tipo\nProduto;-1;A;001;Antigos;talvez;OUTRO\nOutro;1.234,56;A;001;Inexistente;sim;STANDARD",
    categories,
  );
  for (const pattern of [/preco/, /Categoria/, /ativo/, /repetido/])
    assert.match(rows[0].errors.join(" "), pattern);
  assert.match(rows[1].errors.join(" "), /repetido/);
  assert.equal(rows[0].line, 2);
});
test("CSV bloqueia excesso de produtos e identifica campos ausentes", () => {
  assert.throws(
    () =>
      parseProductCsv(
        "nome;preco\n" + Array(501).fill("Produto;1").join("\n"),
        [],
      ),
    /500/,
  );
  const rows = parseProductCsv("nome;preco;sku\nProduto;1\nA;2;001", []);
  assert.match(rows[0].errors.join(" "), /Quantidade/);
  assert.match(rows[1].errors.join(" "), /Nome/);
});
