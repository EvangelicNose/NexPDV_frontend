import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "../../features/auth/auth-context";
import { catalogScope } from "../../features/catalog/catalog-local";
import {
  createProduct,
  listCategories,
} from "../../features/catalog/catalog.api";
import {
  CSV_MAX_BYTES,
  CSV_MAX_ROWS,
  PRODUCT_CSV_TEMPLATE,
  parseProductCsv,
  type CsvProductRow,
} from "../../features/catalog/product-csv";
import { ApiError } from "../../lib/api";

type Row = CsvProductRow & {
  status: "pending" | "created" | "failed" | "unknown";
  message?: string;
};
const labels = {
  pending: "Aguardando",
  created: "Cadastrado",
  failed: "Não cadastrado",
  unknown: "Resultado incerto",
};
export function ImportProductsPage() {
  const { session } = useAuth();
  if (!session?.company || !session.permissions?.includes("product.create"))
    return (
      <section className="catalog-panel">
        <p role="alert">Você não tem permissão para importar produtos.</p>
        <Link to="/catalogo">Voltar ao catálogo</Link>
      </section>
    );
  return (
    <ProductCsvImporter key={catalogScope()} companyId={session.company.id} />
  );
}
function ProductCsvImporter({ companyId }: { companyId: string }) {
  const scope = catalogScope();
  const client = useQueryClient();
  const categories = useQuery({
    queryKey: ["categories", scope],
    queryFn: () => listCategories(),
  });
  const [rows, setRows] = useState<Row[]>([]);
  const [filename, setFilename] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [started, setStarted] = useState(false);
  const [notice, setNotice] = useState("");
  const lock = useRef(false),
    stop = useRef(false),
    mounted = useRef(true),
    version = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stop.current = true;
    };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [busy]);
  async function selectFile(file?: File) {
    const current = ++version.current;
    setRows([]);
    setError("");
    setNotice("");
    setStarted(false);
    setFilename(file?.name ?? "");
    if (!file) return;
    if (file.size > CSV_MAX_BYTES) {
      setError("O arquivo deve ter no máximo 1 MB.");
      return;
    }
    setReading(true);
    try {
      const text = await file.text();
      if (current !== version.current || !mounted.current) return;
      const parsed = parseProductCsv(text, categories.data ?? []);
      setRows(parsed.map((row) => ({ ...row, status: "pending" })));
    } catch (reason) {
      if (current === version.current && mounted.current)
        setError(
          reason instanceof Error
            ? reason.message
            : "Não foi possível ler o CSV. Salve-o em UTF-8.",
        );
    } finally {
      if (current === version.current && mounted.current) setReading(false);
    }
  }
  async function importRows() {
    if (
      lock.current ||
      !rows.length ||
      rows.some((row) => row.errors.length || row.status === "unknown")
    )
      return;
    lock.current = true;
    stop.current = false;
    setBusy(true);
    setStarted(true);
    setError("");
    setNotice("");
    const next = rows.map((row) => ({ ...row }));
    try {
      for (const row of next) {
        if (stop.current || !mounted.current || catalogScope() !== scope) break;
        if (row.status !== "pending" || !row.input) continue;
        try {
          await createProduct({ ...row.input, companyId });
          row.status = "created";
        } catch (reason) {
          if (
            reason instanceof ApiError &&
            reason.status >= 400 &&
            reason.status < 500
          ) {
            row.status = "failed";
            row.message = reason.message;
            if ([401, 403, 429].includes(reason.status)) stop.current = true;
          } else {
            row.status = "unknown";
            row.message =
              "Não foi possível confirmar o cadastro. Confira o catálogo antes de reenviar esta linha.";
            stop.current = true;
          }
        }
        if (mounted.current) setRows(next.map((item) => ({ ...item })));
      }
      if (mounted.current)
        setNotice(
          stop.current
            ? "Importação interrompida. Confira o resultado de cada linha."
            : "Importação concluída. Confira o resultado de cada linha.",
        );
    } finally {
      if (catalogScope() === scope)
        await client
          .invalidateQueries({ queryKey: ["products", scope] })
          .catch(() => {
            if (mounted.current)
              setError(
                "Atualize o catálogo para consultar os produtos cadastrados.",
              );
          });
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const invalid = rows.filter((row) => row.errors.length).length;
  const pending = rows.filter((row) => row.status === "pending").length;
  return (
    <section className="catalog-panel categories-panel csv-import-panel">
      <Link
        className="back-link"
        to="/catalogo"
        onClick={() => {
          stop.current = true;
        }}
      >
        Voltar ao catálogo
      </Link>
      <header>
        <div>
          <span className="panel-kicker">Cadastro em lote</span>
          <h2>Importar produtos por CSV</h2>
        </div>
        <a
          className="csv-template"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(PRODUCT_CSV_TEMPLATE)}`}
          download="modelo-produtos.csv"
        >
          Baixar modelo CSV
        </a>
      </header>
      <p>
        Preencha o modelo e salve como CSV UTF-8. Limite de {CSV_MAX_ROWS}{" "}
        produtos e 1 MB por arquivo. A importação cria novos produtos.
      </p>
      <p>
        Obrigatórios: <strong>nome</strong> e <strong>preco</strong>. Use preços
        como 19,90 ou 19.90, sem separador de milhares. Para ativo e
        controla_estoque, use sim ou nao. Categorias devem existir e estar
        ativas.
      </p>
      <p>
        SKU e código de barras são textos: preserve os zeros à esquerda na
        planilha. Estoque inicial, variações e adicionais são configurados após
        o cadastro.
      </p>
      {categories.isError && (
        <div role="alert">
          <p>Não foi possível carregar as categorias.</p>
          <button onClick={() => void categories.refetch()}>
            Tentar novamente
          </button>
        </div>
      )}
      <label className="csv-file-label">
        Arquivo CSV
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy || reading || !categories.isSuccess}
          onChange={(event) => void selectFile(event.target.files?.[0])}
        />
      </label>
      {reading && <p role="status">Lendo arquivo…</p>}
      {error && (
        <p role="alert" className="category-error">
          {error}
        </p>
      )}
      {filename && rows.length > 0 && (
        <>
          <p>
            {filename}: {rows.length} produtos, {invalid} com erros de
            validação.
          </p>
          {invalid > 0 && (
            <p role="alert" className="category-error">
              Corrija as linhas indicadas e selecione o arquivo novamente antes
              de importar.
            </p>
          )}
          {started && (
            <p role="status">
              {rows.filter((row) => row.status === "created").length}{" "}
              cadastrados ·{" "}
              {rows.filter((row) => row.status === "failed").length} recusados ·{" "}
              {rows.filter((row) => row.status === "unknown").length} sem
              confirmação · {pending} aguardando.
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          <div className="csv-table-scroll">
            <table className="csv-preview">
              <caption>Prévia e resultado da importação</caption>
              <thead>
                <tr>
                  <th>Linha</th>
                  <th>Produto</th>
                  <th>SKU</th>
                  <th>Preço</th>
                  <th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.line}>
                    <td>{row.line}</td>
                    <td>{row.name || "Sem nome"}</td>
                    <td>{row.input?.sku ?? "—"}</td>
                    <td>
                      {row.input
                        ? new Intl.NumberFormat("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                          }).format(row.input.basePrice)
                        : "—"}
                    </td>
                    <td>
                      {row.errors.length
                        ? row.errors.join(" ")
                        : (row.message ??
                          (started
                            ? labels[row.status]
                            : "Pronto para importar"))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="category-actions csv-import-actions">
            <button
              disabled={
                busy ||
                reading ||
                !!invalid ||
                !pending ||
                rows.some((row) => row.status === "unknown") ||
                !categories.isSuccess
              }
              onClick={() => void importRows()}
            >
              {busy
                ? "Importando…"
                : started
                  ? `Continuar ${pending} pendentes`
                  : `Importar ${pending} produtos`}
            </button>
            {busy && (
              <button
                onClick={() => {
                  stop.current = true;
                }}
              >
                Parar após o produto atual
              </button>
            )}
          </div>
          {rows.some((row) => row.status === "failed") && (
            <p>
              As linhas recusadas não foram cadastradas. Corrija-as e envie um
              novo CSV contendo apenas essas linhas.
            </p>
          )}
          {rows.some((row) => row.status === "unknown") && (
            <p role="alert">
              Confira no catálogo se o produto sem confirmação foi cadastrado
              antes de enviar outro arquivo. Os produtos confirmados não devem
              ser reenviados.
            </p>
          )}
        </>
      )}
    </section>
  );
}
