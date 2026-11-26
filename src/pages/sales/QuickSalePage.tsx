import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  LoaderCircle,
  Minus,
  PackageSearch,
  Pencil,
  Plus,
  QrCode,
  ShoppingBasket,
  Trash2,
  Zap,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Link } from "react-router-dom";
import { MoneyInput } from "../../components/ui/MoneyInput";
import { SearchInput } from "../../components/ui/SearchInput";
import { EmptyState, LoadingState } from "../../components/ui/States";
import { useAuth } from "../../features/auth/auth-context";
import { listCashSessions } from "../../features/cash/cash.api";
import { listProducts } from "../../features/catalog/catalog.api";
import { catalogScope } from "../../features/catalog/catalog-local";
import type { Product } from "../../features/catalog/catalog.types";
import {
  needsConfiguration,
  selectableOptionGroups,
  selectedOptions,
  toOptionInputs,
} from "../../features/catalog/options";
import { lineCents, unitPriceCents } from "../../features/catalog/pricing";
import {
  ProductItemModal,
  type ItemSelection,
} from "../../features/catalog/ProductItemModal";
import { PixPaymentModal } from "../../features/pix/PixPaymentModal";
import {
  createQuickSale,
  prepareQuickPix,
  type QuickSaleInput,
} from "../../features/sales/sales.api";
import {
  paymentMethodLabels,
  type PaymentMethod,
  type Sale,
} from "../../features/sales/sales.types";
import { ApiError } from "../../lib/api";
import { useIdempotencyKey } from "../../lib/idempotency";
import { invalidateAfter, queryRoots } from "../../lib/query-keys";
import "./sale.css";
import "./quick-sale.css";

type Line = { key: string; product: Product; selection: ItemSelection };
type Result = {
  kind: "completed" | "pix-pending" | "pix-received";
  orderId: string;
  sequence: number;
  total: string;
  changeCents?: number;
};

const MAX_LINES = 100;
const money = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    cents / 100,
  );
const quantityOf = (selection: ItemSelection) =>
  Number(selection.quantity.replace(",", "."));
const formatQuantity = (value: number) =>
  value.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
/** Same product, variant and add-ons → same cart line. */
const lineKey = (productId: string, selection: ItemSelection) =>
  [
    productId,
    selection.productVariantId,
    [...selection.optionIds].sort().join("+"),
  ].join("|");
const methodIcon = (method: PaymentMethod) =>
  method === "CASH" ? Banknote : method === "PIX" ? QrCode : CreditCard;
// The register used last on this device, so the cashier doesn't pick it on every sale.
const sessionStorageKey = (establishmentId: string) =>
  `nexpdv.quick-sale.cash-session:${establishmentId}`;

export function QuickSalePage() {
  const { currentEstablishment } = useAuth();
  return currentEstablishment ? (
    <QuickSaleTerminal
      key={currentEstablishment.id}
      establishmentId={currentEstablishment.id}
    />
  ) : (
    <p>Selecione uma unidade para iniciar a venda.</p>
  );
}

function QuickSaleTerminal({ establishmentId }: { establishmentId: string }) {
  const client = useQueryClient();
  const searchInput = useRef<HTMLInputElement>(null);
  const saleKey = useIdempotencyKey();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [editor, setEditor] = useState<{
    product: Product;
    lineKey: string | null;
    initial?: Partial<ItemSelection>;
  } | null>(null);
  const [sessionId, setSessionId] = useState(
    () => localStorage.getItem(sessionStorageKey(establishmentId)) ?? "",
  );
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [receivedCents, setReceivedCents] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [pixSale, setPixSale] = useState<Sale | null>(null);
  const pixReceived = useRef(false);

  const products = useQuery({
    queryKey: ["products", catalogScope(), "quick-sale"],
    queryFn: () => listProducts({ active: true }),
  });
  const sessions = useQuery({
    queryKey: [queryRoots.cashSessions, "open", establishmentId],
    queryFn: () => listCashSessions(establishmentId, "OPEN"),
  });
  const openSessions = useMemo(() => sessions.data ?? [], [sessions.data]);
  const session = openSessions.find((item) => item.id === sessionId);
  const methods = useMemo(
    () => session?.cashRegister.paymentMethods ?? [],
    [session],
  );

  // Keep a valid register selected: the remembered one if still open, or the only one open.
  useEffect(() => {
    if (
      !sessions.isSuccess ||
      openSessions.some((item) => item.id === sessionId)
    )
      return;
    setSessionId(openSessions.length === 1 ? openSessions[0].id : "");
  }, [sessions.isSuccess, openSessions, sessionId]);
  useEffect(() => {
    if (sessionId)
      localStorage.setItem(sessionStorageKey(establishmentId), sessionId);
  }, [establishmentId, sessionId]);
  useEffect(() => {
    if (method && !methods.some((item) => item.method === method))
      setMethod("");
  }, [method, methods]);
  // Bring the result banner into view (on mobile the cart sits below the catalog).
  useEffect(() => {
    if (result) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [result]);

  const categories = useMemo(() => {
    const unique = new Map<string, string>();
    for (const product of products.data ?? [])
      if (product.category)
        unique.set(product.category.id, product.category.name);
    return [...unique]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [products.data]);
  const visibleProducts = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return (products.data ?? []).filter((product) => {
      if (categoryId && product.category?.id !== categoryId) return false;
      if (!term) return true;
      const variants = product.variants.filter((variant) => variant.active);
      return [
        product.name,
        product.sku,
        product.barcode,
        product.category?.name,
        ...variants.flatMap((variant) => [
          variant.name,
          variant.sku,
          variant.barcode,
        ]),
      ].some((value) => value?.toLocaleLowerCase("pt-BR").includes(term));
    });
  }, [products.data, search, categoryId]);

  const totals = lines.reduce(
    (sum, line) => {
      const cents = lineCents(
        line.product,
        {
          productVariantId: line.selection.productVariantId,
          optionIds: line.selection.optionIds,
          quantity: quantityOf(line.selection),
        },
        establishmentId,
      );
      return {
        base: sum.base + cents.base,
        additions: sum.additions + cents.additions,
        total: sum.total + cents.total,
      };
    },
    { base: 0, additions: 0, total: 0 },
  );
  const units = lines.reduce(
    (sum, line) => sum + quantityOf(line.selection),
    0,
  );
  const changeCents =
    method === "CASH" && receivedCents !== null
      ? receivedCents - totals.total
      : null;
  const busy = submitting || pixSale !== null;

  const focusSearch = () =>
    requestAnimationFrame(() => searchInput.current?.focus());
  const clearFeedback = () => {
    setError("");
    setResult(null);
  };

  const addLine = (
    product: Product,
    selection: ItemSelection,
    replaceKey: string | null = null,
  ) => {
    const key = lineKey(product.id, selection);
    // Editing a line removes it first; identical configurations merge into one line.
    const rest = replaceKey
      ? lines.filter((line) => line.key !== replaceKey)
      : lines;
    const existing = rest.find((line) => line.key === key);
    if (existing) {
      const quantity =
        Math.round(
          (quantityOf(existing.selection) + quantityOf(selection)) * 1000,
        ) / 1000;
      setLines(
        rest.map((line) =>
          line === existing
            ? {
                ...line,
                selection: { ...line.selection, quantity: String(quantity) },
              }
            : line,
        ),
      );
      return;
    }
    if (rest.length >= MAX_LINES) {
      setError(`A venda permite até ${MAX_LINES} itens diferentes.`);
      return;
    }
    const updated = { key, product, selection };
    const index = replaceKey
      ? lines.findIndex((line) => line.key === replaceKey)
      : rest.length;
    setLines([...rest.slice(0, index), updated, ...rest.slice(index)]);
  };

  const chooseProduct = (
    product: Product,
    initial?: Partial<ItemSelection>,
  ) => {
    clearFeedback();
    if (!needsConfiguration(product)) {
      addLine(product, {
        productVariantId: "",
        quantity: "1",
        notes: "",
        optionIds: [],
      });
      return;
    }
    setEditor({ product, lineKey: null, initial });
  };

  // Enter on an exact SKU or barcode adds that product (or variant) directly, as a scanner would.
  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const code = search.trim().toLocaleLowerCase("pt-BR");
    if (!code) return;
    const matches = (products.data ?? []).flatMap((product) => [
      ...([product.sku, product.barcode].some(
        (value) => value?.toLocaleLowerCase("pt-BR") === code,
      )
        ? [{ product, variantId: "" }]
        : []),
      ...product.variants
        .filter(
          (variant) =>
            variant.active &&
            [variant.sku, variant.barcode].some(
              (value) => value?.toLocaleLowerCase("pt-BR") === code,
            ),
        )
        .map((variant) => ({ product, variantId: variant.id })),
    ]);
    if (matches.length === 1) {
      const { product, variantId } = matches[0];
      setSearch("");
      // A scanned variant is already chosen; open the modal only if add-ons are still needed.
      if (
        variantId &&
        !selectableOptionGroups(product).some((group) => group.options.length)
      )
        addLine(product, {
          productVariantId: variantId,
          quantity: "1",
          notes: "",
          optionIds: [],
        });
      else
        chooseProduct(
          product,
          variantId ? { productVariantId: variantId } : undefined,
        );
    } else if (matches.length > 1)
      setError(
        "Esse código está cadastrado em mais de um item. Escolha o produto na lista.",
      );
    else if (visibleProducts.length === 1) {
      setSearch("");
      chooseProduct(visibleProducts[0]);
    }
  };

  const changeQuantity = (line: Line, delta: number) => {
    const next = Math.round((quantityOf(line.selection) + delta) * 1000) / 1000;
    if (next <= 0) return;
    setLines((current) =>
      current.map((item) =>
        item.key === line.key
          ? {
              ...item,
              selection: { ...item.selection, quantity: String(next) },
            }
          : item,
      ),
    );
  };

  const reset = () => {
    setLines([]);
    setReceivedCents(null);
    setMethod("");
    setSearch("");
    focusSearch();
  };

  const finish = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!lines.length) return setError("Adicione ao menos um produto.");
    if (!session)
      return setError("Selecione um caixa aberto para registrar a venda.");
    if (!method || !methods.some((item) => item.method === method))
      return setError("Selecione um meio de pagamento disponível neste caixa.");
    if (
      method === "CASH" &&
      (receivedCents === null || receivedCents < totals.total)
    )
      return setError(
        "O valor recebido em dinheiro deve ser igual ou maior que o total.",
      );
    const input: QuickSaleInput = {
      establishmentId,
      items: lines.map((line) => ({
        productId: line.product.id,
        ...(line.selection.productVariantId && {
          productVariantId: line.selection.productVariantId,
        }),
        quantity: quantityOf(line.selection),
        options: toOptionInputs(line.selection.optionIds),
        discount: 0,
      })),
      payments: [
        {
          method,
          amount: (totals.total / 100).toFixed(2),
          cashRegisterSessionId: session.id,
        },
      ],
      discount: 0,
      fees: 0,
    };
    setSubmitting(true);
    try {
      // Same cart and payment → same key, so retrying after a lost response cannot charge twice.
      const key = saleKey.keyFor(input);
      if (method === "PIX") {
        const sale = await prepareQuickPix(input, key);
        saleKey.reset();
        pixReceived.current = false;
        setPixSale(sale);
      } else {
        const sale = await createQuickSale(input, key);
        saleKey.reset();
        setResult({
          kind: "completed",
          orderId: sale.orderId,
          sequence: sale.sequence,
          total: sale.total,
          changeCents: method === "CASH" ? (changeCents ?? 0) : undefined,
        });
        reset();
      }
      void invalidateAfter(client, "saleChanged");
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Não foi possível confirmar a venda. Tente novamente: a mesma venda não será registrada duas vezes.",
      );
      void sessions.refetch();
    } finally {
      setSubmitting(false);
    }
  };

  const closePix = () => {
    if (!pixSale) return;
    // The sale exists from here on; the cart is cleared and the pending Pix can be resumed from the order.
    setResult((current) =>
      current?.kind === "completed"
        ? current
        : {
            kind: pixReceived.current ? "pix-received" : "pix-pending",
            orderId: pixSale.orderId,
            sequence: pixSale.sequence,
            total: pixSale.total,
          },
    );
    setPixSale(null);
    reset();
  };

  return (
    <section className="pos-page quick-sale-page page-enter">
      <header className="pos-heading">
        <div>
          <span className="eyebrow">Frente de caixa</span>
          <h1>Venda rápida</h1>
        </div>
        <span className="pos-badge">
          <ShoppingBasket size={17} /> {formatQuantity(units)}{" "}
          {units === 1 ? "unidade" : "unidades"}
        </span>
      </header>

      {result && (
        <div className="pos-success" role="status">
          {result.kind === "completed" ? (
            <CheckCircle2 size={23} />
          ) : (
            <QrCode size={23} />
          )}
          <div>
            <strong>
              {result.kind === "completed"
                ? `Venda #${String(result.sequence).padStart(4, "0")} concluída`
                : result.kind === "pix-received"
                  ? "Pix confirmado · finalize a venda no pedido"
                  : "Pagamento Pix pendente"}
            </strong>
            <span>
              {result.kind === "completed"
                ? `${money(Math.round(Number(result.total) * 100))} recebidos${result.changeCents ? ` · troco ${money(result.changeCents)}` : ""}. Pronto para a próxima venda.`
                : "A venda fica aguardando a confirmação manual do recebimento."}
            </span>
          </div>
          <Link to={`/pedidos/${result.orderId}`}>
            {result.kind === "completed" ? "Ver venda" : "Retomar pagamento"}
          </Link>
        </div>
      )}
      {error && (
        <div className="pos-error" role="alert">
          {error}
        </div>
      )}

      <div className="pos-grid">
        <div className="pos-main">
          <section className="pos-list quick-sale-catalog max-h-[calc(100vh-300px)] overflow-y-auto">
            <div className="sticky top-0 z-10 bg-white">
              <header className="px-5.5 py-4.5 pb-0">
                <h2>Produtos</h2>
                <span>{visibleProducts.length} disponíveis</span>
              </header>
              <div className="quick-sale-filters">
                <SearchInput
                  ref={searchInput}
                  autoFocus
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={onSearchKeyDown}
                  placeholder="Buscar por nome ou escanear SKU / código de barras"
                  aria-label="Buscar produtos"
                  disabled={busy}
                />
                {categories.length > 0 && (
                  <div
                    className="quick-sale-categories"
                    role="group"
                    aria-label="Filtrar por categoria"
                  >
                    <button
                      type="button"
                      className={!categoryId ? "selected" : ""}
                      aria-pressed={!categoryId}
                      onClick={() => setCategoryId("")}
                    >
                      Todos
                    </button>
                    {categories.map((category) => (
                      <button
                        type="button"
                        key={category.id}
                        className={categoryId === category.id ? "selected" : ""}
                        aria-pressed={categoryId === category.id}
                        onClick={() => setCategoryId(category.id)}
                      >
                        {category.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {products.isLoading ? (
              <LoadingState label="Carregando produtos..." />
            ) : products.isError ? (
              <EmptyState
                role="alert"
                title="Não foi possível carregar os produtos"
              >
                <button
                  type="button"
                  className="inline-action"
                  onClick={() => void products.refetch()}
                >
                  Tentar novamente
                </button>
              </EmptyState>
            ) : !visibleProducts.length ? (
              <EmptyState
                icon={PackageSearch}
                title="Nenhum produto encontrado"
                description="Ajuste a busca ou a categoria."
              />
            ) : (
              <div className="order-catalog-grid quick-sale-grid">
                {visibleProducts.map((product) => {
                  const variants = product.variants.filter(
                    (variant) => variant.active,
                  );
                  const hasOptions = selectableOptionGroups(product).some(
                    (group) => group.options.length,
                  );
                  const inCart = lines
                    .filter((line) => line.product.id === product.id)
                    .reduce((sum, line) => sum + quantityOf(line.selection), 0);
                  return (
                    <button
                      type="button"
                      className="order-catalog-product"
                      key={product.id}
                      onClick={() => chooseProduct(product)}
                      disabled={busy}
                    >
                      <span className="order-catalog-product-icon">
                        <PackageSearch size={26} />
                        {inCart > 0 && <b>{formatQuantity(inCart)}</b>}
                      </span>
                      <small>{product.category?.name ?? "Sem categoria"}</small>
                      <strong>{product.name}</strong>
                      <span className="order-catalog-product-price">
                        {variants.length ? "a partir de " : ""}
                        {money(
                          Math.min(
                            unitPriceCents(product, undefined, establishmentId),
                            ...variants.map((variant) =>
                              unitPriceCents(product, variant, establishmentId),
                            ),
                          ),
                        )}
                        <Plus size={17} />
                      </span>
                      <small>
                        {[
                          variants.length
                            ? `${variants.length} ${variants.length === 1 ? "variação" : "variações"}`
                            : "",
                          hasOptions ? "com adicionais" : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Toque para adicionar"}
                      </small>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <aside className="pos-summary quick-sale-summary">
          <span className="eyebrow">Carrinho</span>
          <h2>
            {lines.length} {lines.length === 1 ? "item" : "itens"}
          </h2>
          {!lines.length ? (
            <p className="quick-sale-empty-cart">
              Toque nos produtos para adicioná-los.
            </p>
          ) : (
            <ul className="quick-sale-cart">
              {lines.map((line) => {
                const variant = line.product.variants.find(
                  (item) => item.id === line.selection.productVariantId,
                );
                const addOns = selectedOptions(
                  line.product,
                  line.selection.optionIds,
                );
                const cents = lineCents(
                  line.product,
                  {
                    productVariantId: line.selection.productVariantId,
                    optionIds: line.selection.optionIds,
                    quantity: quantityOf(line.selection),
                  },
                  establishmentId,
                );
                return (
                  <li key={line.key}>
                    <div className="quick-sale-cart-copy">
                      <strong>{line.product.name}</strong>
                      {(variant || addOns.length > 0) && (
                        <small>
                          {[
                            variant?.name,
                            ...addOns.map((option) => `+ ${option.name}`),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      )}
                    </div>
                    <strong className="quick-sale-cart-price">
                      {money(cents.total)}
                    </strong>
                    <div className="quick-sale-cart-actions">
                      <div className="quick-sale-stepper">
                        <button
                          type="button"
                          aria-label={`Diminuir ${line.product.name}`}
                          disabled={busy || quantityOf(line.selection) <= 1}
                          onClick={() => changeQuantity(line, -1)}
                        >
                          <Minus size={14} />
                        </button>
                        <span aria-label="Quantidade">
                          {formatQuantity(quantityOf(line.selection))}
                        </span>
                        <button
                          type="button"
                          aria-label={`Aumentar ${line.product.name}`}
                          disabled={busy}
                          onClick={() => changeQuantity(line, 1)}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      {needsConfiguration(line.product) && (
                        <button
                          type="button"
                          className="quick-sale-icon-button"
                          aria-label={`Editar ${line.product.name}`}
                          disabled={busy}
                          onClick={() =>
                            setEditor({
                              product: line.product,
                              lineKey: line.key,
                              initial: line.selection,
                            })
                          }
                        >
                          <Pencil size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="pos-remove"
                        aria-label={`Remover ${line.product.name}`}
                        disabled={busy}
                        onClick={() =>
                          setLines((current) =>
                            current.filter((item) => item.key !== line.key),
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <form
            onSubmit={(event) => void finish(event)}
            className="quick-sale-payment"
          >
            <fieldset disabled={busy}>
              <label className="pos-register-label">
                <span>Caixa</span>
                <select
                  value={sessionId}
                  onChange={(event) => setSessionId(event.target.value)}
                >
                  <option value="">Selecione o caixa</option>
                  {openSessions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.cashRegister.name} · {item.cashRegister.code}
                    </option>
                  ))}
                </select>
              </label>
              {sessions.isError && (
                <p className="pos-inline-error">
                  Não foi possível carregar os caixas.{" "}
                  <button type="button" onClick={() => void sessions.refetch()}>
                    Tentar novamente
                  </button>
                </p>
              )}
              {sessions.isSuccess && !openSessions.length && (
                <p className="pos-inline-error">
                  Nenhum caixa aberto.{" "}
                  <Link to="/caixa/abrir">Abrir caixa</Link>
                </p>
              )}
              {session && !methods.length && (
                <p className="pos-inline-error">
                  Este caixa não possui meios de pagamento configurados.
                </p>
              )}
              {methods.length > 0 && (
                <div
                  className="pos-methods quick-sale-methods"
                  role="radiogroup"
                  aria-label="Meio de pagamento"
                >
                  {methods.map((item) => {
                    const Icon = methodIcon(item.method);
                    return (
                      <label
                        key={item.method}
                        className={method === item.method ? "selected" : ""}
                      >
                        <input
                          type="radio"
                          name="quick-sale-method"
                          value={item.method}
                          checked={method === item.method}
                          onChange={() => setMethod(item.method)}
                        />
                        <Icon size={17} /> {paymentMethodLabels[item.method]}
                      </label>
                    );
                  })}
                </div>
              )}
              {method === "CASH" && (
                <div className="quick-sale-cash">
                  <label>
                    <span>Valor recebido</span>
                    <MoneyInput
                      value={receivedCents}
                      onChange={setReceivedCents}
                    />
                  </label>
                  <div
                    className={
                      changeCents !== null && changeCents >= 0 ? "valid" : ""
                    }
                  >
                    <span>Troco</span>
                    <strong>
                      {changeCents !== null && changeCents >= 0
                        ? money(changeCents)
                        : "—"}
                    </strong>
                  </div>
                </div>
              )}
            </fieldset>
            <dl>
              <div>
                <dt>Produtos</dt>
                <dd>{money(totals.base)}</dd>
              </div>
              <div>
                <dt>Adicionais</dt>
                <dd>{money(totals.additions)}</dd>
              </div>
            </dl>
            <div className="pos-total">
              <span>Total a pagar</span>
              <strong>{money(totals.total)}</strong>
            </div>
            <button
              className="primary-button pos-checkout"
              disabled={busy || !lines.length || !session || !method}
            >
              {submitting ? (
                <LoaderCircle size={18} className="spin" />
              ) : method === "PIX" ? (
                <QrCode size={18} />
              ) : (
                <Zap size={18} />
              )}{" "}
              {submitting
                ? "Concluindo venda..."
                : method === "PIX"
                  ? "Gerar QR Code Pix"
                  : "Finalizar venda"}
            </button>
            {lines.length > 0 && (
              <button
                type="button"
                className="quick-sale-clear"
                disabled={busy}
                onClick={() => {
                  setLines([]);
                  clearFeedback();
                }}
              >
                Limpar carrinho
              </button>
            )}
            <small className="pos-summary-note">
              A venda é registrada como concluída, com pagamento no caixa e
              baixa de estoque.
            </small>
          </form>
        </aside>
      </div>

      {editor && (
        <ProductItemModal
          key={`${editor.product.id}-${editor.lineKey ?? "new"}`}
          product={editor.product}
          establishmentId={establishmentId}
          initial={editor.initial}
          editing={editor.lineKey !== null}
          showNotes={false}
          addLabel="Adicionar à venda"
          onSave={(selection) => {
            addLine(editor.product, selection, editor.lineKey);
            setEditor(null);
            focusSearch();
          }}
          onClose={() => {
            setEditor(null);
            focusSearch();
          }}
        />
      )}
      {pixSale && (
        <PixPaymentModal
          saleId={pixSale.id}
          establishmentId={establishmentId}
          initialCashSessionId={sessionId}
          onClose={closePix}
          onPaid={() => {
            pixReceived.current = true;
          }}
          onFinalized={(sale) => {
            setResult({
              kind: "completed",
              orderId: sale.orderId,
              sequence: sale.sequence,
              total: sale.total,
            });
            void invalidateAfter(client, "saleChanged");
          }}
        />
      )}
    </section>
  );
}
