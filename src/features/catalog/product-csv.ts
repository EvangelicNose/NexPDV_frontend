import type { Category } from "./catalog.types";

export const CSV_MAX_ROWS = 500;
export const CSV_MAX_BYTES = 1024 * 1024;
export const PRODUCT_CSV_TEMPLATE =
  '\uFEFFnome;preco;descricao;sku;codigo_barras;categoria;preco_custo;ativo;controla_estoque;tipo\r\n"Produto de exemplo";19,90;"Descrição do produto";PROD-001;0012345678901;;10,00;sim;nao;STANDARD\r\n';
export type CsvProductInput = {
  name: string;
  basePrice: number;
  description?: string;
  sku?: string;
  barcode?: string;
  categoryId?: string;
  costPrice?: number;
  active: boolean;
  trackInventory: boolean;
  type: "STANDARD" | "COMBO";
};
export type CsvProductRow = {
  line: number;
  name: string;
  errors: string[];
  input?: CsvProductInput;
};

// Quoted fields may contain delimiters, escaped quotes and physical newlines.
function records(source: string, delimiter: string) {
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [],
    field = "",
    quoted = false,
    closed = false,
    line = 1,
    start = 1;
  const pushField = () => {
    cells.push(field);
    field = "";
    closed = false;
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        field += char;
        if (char === "\n") line++;
      }
    } else if (char === delimiter) pushField();
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      pushField();
      if (cells.some((value) => value.trim()))
        rows.push({ line: start, cells });
      cells = [];
      line++;
      start = line;
    } else if (char === '"' && !field && !closed) quoted = true;
    else {
      if (closed || char === '"')
        throw new Error(`Aspas inválidas na linha ${line}.`);
      field += char;
    }
  }
  if (quoted) throw new Error(`Campo com aspas não fechado na linha ${start}.`);
  pushField();
  if (cells.some((value) => value.trim())) rows.push({ line: start, cells });
  return rows;
}
const normalize = (value: string) => value.trim().toLocaleLowerCase("pt-BR");
const columns = [
  "nome",
  "preco",
  "descricao",
  "sku",
  "codigo_barras",
  "categoria",
  "preco_custo",
  "ativo",
  "controla_estoque",
  "tipo",
];
export function parseProductCsv(
  text: string,
  categories: Category[],
): CsvProductRow[] {
  if (text.includes("\uFFFD"))
    throw new Error(
      "O arquivo contém caracteres inválidos. Salve o CSV em UTF-8.",
    );
  const source = text.replace(/^\uFEFF/, "");
  // The first record is a header; delimiters in quoted cells are ignored.
  let quoted = false,
    semicolons = 0,
    commas = 0;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') i++;
      else quoted = !quoted;
    }
    if (!quoted) {
      if (char === "\n" || char === "\r") break;
      if (char === ";") semicolons++;
      if (char === ",") commas++;
    }
  }
  const rows = records(source, semicolons >= commas ? ";" : ",");
  if (rows.length < 2)
    throw new Error("O CSV precisa de um cabeçalho e pelo menos um produto.");
  if (rows.length - 1 > CSV_MAX_ROWS)
    throw new Error(`Importe no máximo ${CSV_MAX_ROWS} produtos por arquivo.`);
  const headers = rows[0].cells.map(normalize);
  if (new Set(headers).size !== headers.length)
    throw new Error("O cabeçalho contém colunas repetidas.");
  if (!headers.includes("nome") || !headers.includes("preco"))
    throw new Error(
      "As colunas nome e preco são obrigatórias. Baixe o modelo.",
    );
  const unknown = headers.filter((header) => !columns.includes(header));
  if (unknown.length)
    throw new Error(
      `Colunas desconhecidas: ${unknown.join(", ")}. Use o modelo disponível.`,
    );
  const seenSku = new Map<string, CsvProductRow>(),
    seenBarcode = new Map<string, CsvProductRow>();
  return rows.slice(1).map((row) => {
    const errors: string[] = [];
    const values = Object.fromEntries(
      headers.map((header, index) => [header, (row.cells[index] ?? "").trim()]),
    );
    if (row.cells.length !== headers.length)
      errors.push("Quantidade de campos diferente do cabeçalho.");
    if (values.nome.length < 2 || values.nome.length > 160)
      errors.push("Nome deve ter de 2 a 160 caracteres.");
    for (const [key, max] of [
      ["descricao", 1000],
      ["sku", 80],
      ["codigo_barras", 80],
    ] as const) {
      if ((values[key]?.length ?? 0) > max)
        errors.push(`${key}: máximo de ${max} caracteres.`);
    }
    function price(key: string, optional = false) {
      const value = values[key] ?? "";
      if (!value && optional) return undefined;
      if (!/^\d{1,10}([.,]\d{1,2})?$/.test(value)) {
        errors.push(
          `${key}: informe um valor não negativo com até duas casas, sem separador de milhares.`,
        );
        return 0;
      }
      return Number(value.replace(",", "."));
    }
    function boolean(key: string, fallback: boolean) {
      const value = normalize(values[key] ?? "");
      if (!value) return fallback;
      if (["sim", "true", "1"].includes(value)) return true;
      if (["nao", "não", "false", "0"].includes(value)) return false;
      errors.push(`${key}: use sim ou nao.`);
      return fallback;
    }
    let categoryId: string | undefined;
    if (values.categoria) {
      const matches = categories.filter(
        (category) =>
          category.active &&
          normalize(category.name) === normalize(values.categoria),
      );
      if (matches.length !== 1)
        errors.push(
          "Categoria inexistente, inativa ou ambígua. Cadastre-a antes da importação.",
        );
      else categoryId = matches[0].id;
    }
    const type = (values.tipo || "STANDARD").toUpperCase();
    if (!["STANDARD", "COMBO"].includes(type))
      errors.push("tipo: use STANDARD ou COMBO.");
    const input: CsvProductInput = {
      name: values.nome,
      basePrice: price("preco")!,
      ...(values.descricao && { description: values.descricao }),
      ...(values.sku && { sku: values.sku }),
      ...(values.codigo_barras && { barcode: values.codigo_barras }),
      ...(categoryId && { categoryId }),
      costPrice: price("preco_custo", true),
      active: boolean("ativo", true),
      trackInventory: boolean("controla_estoque", false),
      type: type as CsvProductInput["type"],
    };
    const result: CsvProductRow = {
      line: row.line,
      name: values.nome,
      errors,
      input,
    };
    for (const [key, seen] of [
      ["sku", seenSku],
      ["codigo_barras", seenBarcode],
    ] as const) {
      if (!values[key]) continue;
      const previous = seen.get(values[key]);
      if (previous) {
        errors.push(`${key} repetido na linha ${previous.line}.`);
        previous.errors.push(`${key} repetido na linha ${row.line}.`);
      } else seen.set(values[key], result);
    }
    return result;
  });
}
