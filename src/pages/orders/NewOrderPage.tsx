import { catalogScope } from "../../features/catalog/catalog-local";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  LoaderCircle,
  MapPin,
  PackageSearch,
  Pencil,
  Plus,
  Search,
  ShoppingBasket,
  Trash2,
  UserRound,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../features/auth/auth-context";
import { listProducts } from "../../features/catalog/catalog.api";
import { lineCents, unitPriceCents } from "../../features/catalog/pricing";
import {
  needsConfiguration,
  selectableOptionGroups,
  selectedOptions,
  toOptionInputs,
} from "../../features/catalog/options";
import { ProductItemModal, type ItemSelection } from "../../features/catalog/ProductItemModal";
import type { Product } from "../../features/catalog/catalog.types";
import "../../features/orders/order-catalog.css";
import { listCashSessions } from "../../features/cash/cash.api";
import {
  orderFormSchema,
  type OrderForm,
} from "../../features/orders/order-form.schema";
import { createOrder, listOpenTabs } from "../../features/orders/orders.api";
import { createQuickSale, prepareQuickPix, type QuickSaleInput } from "../../features/sales/sales.api";
import { PixPaymentModal } from "../../features/pix/PixPaymentModal";
import type { Sale } from "../../features/sales/sales.types";
import {
  paymentMethodLabels,
  type PaymentMethod,
} from "../../features/sales/sales.types";
import { ApiError } from "../../lib/api";
import { invalidateAfter, queryRoots } from "../../lib/query-keys";
import { useIdempotencyKey } from "../../lib/idempotency";
import { BackLink } from "../../components/ui/BackLink";
import { PageHeading } from "../../components/layout/PageHeading";
import { FieldError } from "../../components/ui/FormField";
import { MoneyInput } from "../../components/ui/MoneyInput";
const money = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    value,
  );
type ItemDraft = {
  productId: string;
  productVariantId: string;
  quantity: string;
  notes: string;
  optionIds: string[];
};
const emptyItemDraft = (): ItemDraft => ({
  productId: "",
  productVariantId: "",
  quantity: "1",
  notes: "",
  optionIds: [],
});
const sameOptions = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();
export function NewOrderPage() {
  const { currentEstablishment } = useAuth();
  const establishmentId = currentEstablishment?.id;
  const navigate = useNavigate();
  const client = useQueryClient();
  const products = useQuery({
    queryKey: ["products", catalogScope(), "order-form"],
    queryFn: () => listProducts({ active: true }),
  });
  const tabs = useQuery({
    queryKey: [queryRoots.tabs, "open", establishmentId],
    queryFn: () => listOpenTabs(establishmentId!),
    enabled: Boolean(establishmentId),
  });
  const cashSessions = useQuery({
    queryKey: [queryRoots.cashSessions, "open", establishmentId],
    queryFn: () => listCashSessions(establishmentId!, "OPEN"),
    enabled: Boolean(establishmentId),
  });
  const [quickSale, setQuickSale] = useState(false);
  const [quickPayment, setQuickPayment] = useState({
    receivedCents: null as number | null,
    method: "" as PaymentMethod | "",
    cashRegisterSessionId: "",
  });
  const [quickSaleError, setQuickSaleError] = useState("");
  const [pixSale, setPixSale] = useState<Sale | null>(null);
  // Same payload → same key, so retrying after a lost response cannot create a second order or sale.
  const quickSaleKey = useIdempotencyKey();
  const orderKey = useIdempotencyKey();
  const [completedQuickSale, setCompletedQuickSale] = useState<{
    orderId: string;
    sequence: number;
  } | null>(null);
  const [productSearch, setProductSearch] = useState("");
  // Item being configured in the modal: a new line (index null) or an existing cart line.
  const [itemEditor, setItemEditor] = useState<{ product: Product; index: number | null; initial?: ItemSelection } | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<OrderForm>({
    resolver: zodResolver(orderFormSchema),
    defaultValues: {
      type: "DINE_IN",
      tabId: "",
      customerName: "",
      customerPhone: "",
      street: "",
      number: "",
      neighborhood: "",
      city: "",
      notes: "",
      items: [],
    },
  });
  const { fields, append, remove, update } = useFieldArray({
    control,
    name: "items",
  });
  const type = useWatch({ control, name: "type" });
  const items = useWatch({ control, name: "items" });
  const quickSaleAvailable = type === "COUNTER" || type === "TAKEAWAY";
  // Line totals in cents, using the same price resolution as the sale terminal
  // (price lists per unit/variant/period) so the amount sent matches the server.
  // Add-ons are charged per unit of the item, as the server does (option price × item quantity).
  const lineParts = (item: Pick<ItemDraft, "productId" | "productVariantId" | "quantity" | "optionIds">) => {
    const product = products.data?.find((entry) => entry.id === item.productId);
    if (!product) return { base: 0, additions: 0, total: 0 };
    return lineCents(
      product,
      { productVariantId: item.productVariantId, optionIds: item.optionIds ?? [], quantity: Number(item.quantity.replace(",", ".") || 0) },
      establishmentId,
    );
  };
  const subtotalCents = (items ?? []).reduce((sum, item) => sum + lineParts(item).base, 0);
  const additionsCents = (items ?? []).reduce((sum, item) => sum + lineParts(item).additions, 0);
  const totalCents = subtotalCents + additionsCents;
  const selectedCashSession = cashSessions.data?.find(
    (session) => session.id === quickPayment.cashRegisterSessionId,
  );
  const configuredMethods = useMemo(
    () => selectedCashSession?.cashRegister.paymentMethods ?? [],
    [selectedCashSession],
  );
  const filteredProducts = useMemo(() => {
    const term = productSearch.trim().toLocaleLowerCase("pt-BR");
    if (!term) return products.data ?? [];
    return (products.data ?? []).filter((product) =>
      [product.name, product.sku, product.category?.name]
        .filter(Boolean)
        .some((value) => value!.toLocaleLowerCase("pt-BR").includes(term)),
    );
  }, [productSearch, products.data]);
  const addToCart = (item: ItemDraft) => {
    const index = (items ?? []).findIndex(
      (entry) =>
        entry.productId === item.productId &&
        entry.productVariantId === item.productVariantId &&
        entry.notes === item.notes &&
        sameOptions(entry.optionIds ?? [], item.optionIds),
    );
    if (index >= 0) {
      update(index, {
        ...items[index],
        quantity: String(
          Math.round(
            (Number(items[index].quantity.replace(",", ".")) +
              Number(item.quantity.replace(",", "."))) *
              1000,
          ) / 1000,
        ),
      });
    } else append(item);
    clearErrors("items");
  };
  const selectProduct = (product: Product) => {
    // Products with variants or add-ons are configured in the modal before going to the cart.
    if (!needsConfiguration(product)) {
      addToCart({ ...emptyItemDraft(), productId: product.id });
      return;
    }
    setItemEditor({ product, index: null });
  };
  const openEditProductModal = (index: number) => {
    const item = items?.[index];
    const product = products.data?.find((entry) => entry.id === item?.productId);
    if (!item || !product) return;
    setItemEditor({ product, index, initial: { ...item, optionIds: item.optionIds ?? [] } });
  };
  const saveItem = (selection: ItemSelection) => {
    if (!itemEditor) return;
    const item = { productId: itemEditor.product.id, ...selection };
    if (itemEditor.index === null) addToCart(item);
    else update(itemEditor.index, item);
    clearErrors("items");
    setItemEditor(null);
  };
  useEffect(() => {
    if (quickSaleAvailable) return;
    setQuickSale(false);
    setQuickSaleError("");
  }, [quickSaleAvailable]);
  useEffect(() => {
    if (
      quickPayment.method &&
      configuredMethods.some((item) => item.method === quickPayment.method)
    )
      return;
    setQuickPayment((current) => ({
      ...current,
      method: configuredMethods[0]?.method ?? "",
    }));
  }, [configuredMethods, quickPayment.method]);
  const submit = handleSubmit(async (values) => {
    if (!establishmentId) return;
    setQuickSaleError("");
    try {
      if (quickSale && quickSaleAvailable) {
        if (!quickPayment.cashRegisterSessionId) {
          setQuickSaleError("Selecione qual caixa aberto receberá a venda.");
          return;
        }
        if (!quickPayment.method) {
          setQuickSaleError(
            "Selecione um meio de pagamento configurado no terminal.",
          );
          return;
        }
        if (quickPayment.method === "CASH") {
          if (quickPayment.receivedCents === null || quickPayment.receivedCents < totalCents) {
            setQuickSaleError(
              "O valor recebido em dinheiro deve ser igual ou maior que o total da venda.",
            );
            return;
          }
        }
        const input: QuickSaleInput = {
          establishmentId,
          items: values.items.map((item) => ({
            productId: item.productId,
            ...(item.productVariantId && {
              productVariantId: item.productVariantId,
            }),
            quantity: Number(item.quantity.replace(",", ".")),
            options: toOptionInputs(item.optionIds ?? []),
            discount: 0,
          })),
          payments: [
            {
              method: quickPayment.method,
              amount: (totalCents / 100).toFixed(2),
              cashRegisterSessionId: quickPayment.cashRegisterSessionId,
            },
          ],
          discount: 0,
          fees: 0,
        };
        const isPix = quickPayment.method === 'PIX';
        const sale = isPix
          ? await prepareQuickPix(input, quickSaleKey.keyFor(input))
          : await createQuickSale(input, quickSaleKey.keyFor(input));
        quickSaleKey.reset();
        await invalidateAfter(client, "saleChanged");
        if (isPix) { setPixSale(sale); return; }
        setCompletedQuickSale({
          orderId: sale.orderId,
          sequence: sale.sequence,
        });
        return;
      }
      const orderInput = {
        establishmentId,
        type: values.type,
        ...(values.tabId && { tabId: values.tabId }),
        ...(values.notes && { notes: values.notes }),
        ...(values.customerName && {
          customer: {
            name: values.customerName,
            ...(values.customerPhone && { phone: values.customerPhone }),
          },
        }),
        ...(values.type === "DELIVERY" && {
          deliveryAddress: {
            street: values.street,
            number: values.number,
            neighborhood: values.neighborhood,
            city: values.city,
          },
        }),
        discount: 0,
        fees: 0,
        items: values.items.map((item) => ({
          productId: item.productId,
          ...(item.productVariantId && {
            productVariantId: item.productVariantId,
          }),
          quantity: Number(item.quantity.replace(",", ".")),
          options: toOptionInputs(item.optionIds ?? []),
          discount: 0,
          ...(item.notes && { notes: item.notes }),
        })),
      };
      const order = await createOrder(orderInput, orderKey.keyFor(orderInput));
      orderKey.reset();
      await invalidateAfter(client, "orderChanged");
      navigate(`/pedidos/${order.id}`, { replace: true });
    } catch (reason) {
      setError("root.serverError", {
        type: "server",
        message:
          reason instanceof ApiError
            ? reason.message
            : "Não foi possível criar o pedido.",
      });
    }
  });
  const startAnotherQuickSale = () => {
    reset({
      type: quickSaleAvailable ? type : "COUNTER",
      tabId: "",
      customerName: "",
      customerPhone: "",
      street: "",
      number: "",
      neighborhood: "",
      city: "",
      notes: "",
      items: [],
    });
    setQuickPayment((current) => ({ ...current, receivedCents: null }));
    setQuickSaleError("");
    setCompletedQuickSale(null);
  };
  return (
    <>
      <form className="order-editor page-enter" onSubmit={submit} noValidate>
        <BackLink to="/pedidos">Voltar aos pedidos</BackLink>
        <PageHeading
          eyebrow="Novo atendimento"
          title="Novo pedido"
          description="Monte o pedido e revise os valores antes de confirmar."
        />
        {(errors.root?.serverError || quickSaleError) && (
          <div className="form-error" role="alert">
            {errors.root?.serverError?.message || quickSaleError}
          </div>
        )}
        <div className="order-editor-grid">
          <div className="order-builder">
            <section>
              <header>
                <span>
                  <UserRound size={18} />
                </span>
                <div>
                  <strong>1. Atendimento</strong>
                  <small>Canal, cliente, mesa ou endereço</small>
                </div>
              </header>
              <div className="order-type-options">
                {(["DINE_IN", "COUNTER", "TAKEAWAY", "DELIVERY"] as const).map(
                  (value) => (
                    <label
                      className={type === value ? "selected" : ""}
                      key={value}
                    >
                      <input type="radio" value={value} {...register("type")} />
                      {value === "DINE_IN"
                        ? "Salão"
                        : value === "COUNTER"
                          ? "Balcão"
                          : value === "TAKEAWAY"
                            ? "Retirada"
                            : "Delivery"}
                    </label>
                  ),
                )}
              </div>
              {type === "DINE_IN" && (
                <label className="builder-field">
                  Comanda aberta
                  <select {...register("tabId")}>
                    <option value="">Selecione uma comanda</option>
                    {(tabs.data ?? []).map((tab) => (
                      <option value={tab.id} key={tab.id}>
                        {tab.label || `Comanda ${tab.id.slice(0, 8)}`}
                        {tab.table?.number ? ` · Mesa ${tab.table.number}` : ""}
                      </option>
                    ))}
                  </select>
                  <FieldError message={errors.tabId?.message} />
                </label>
              )}
              <div className="customer-fields">
                <label className="builder-field">
                  Cliente <small>Opcional</small>
                  <input
                    {...register("customerName")}
                    placeholder="Nome do cliente"
                  />
                </label>
                <label className="builder-field">
                  Telefone <small>Opcional</small>
                  <input
                    {...register("customerPhone")}
                    placeholder="(00) 00000-0000"
                  />
                </label>
              </div>
              {quickSaleAvailable && (
                <div className="quick-sale-block">
                  <label className="quick-sale-toggle">
                    <input
                      type="checkbox"
                      checked={quickSale}
                      onChange={(event) => {
                        setQuickSale(event.target.checked);
                        setQuickSaleError("");
                      }}
                    />
                    <span aria-hidden="true" />
                    <div>
                      <strong>
                        <Zap size={15} /> Venda rápida
                      </strong>
                      <small>
                        Registra o pagamento no caixa. Pix exige confirmação manual do recebimento.
                      </small>
                    </div>
                  </label>
                  {quickSale && (
                    <div className="quick-sale-fields">
                      <label className="builder-field">
                        Caixa que receberá a venda
                        <select
                          value={quickPayment.cashRegisterSessionId}
                          onChange={(event) => {
                            setQuickPayment({
                              ...quickPayment,
                              cashRegisterSessionId: event.target.value,
                              method: "",
                            });
                            setQuickSaleError("");
                          }}
                        >
                          <option value="">Selecione o caixa aberto</option>
                          {(cashSessions.data ?? []).map((session) => (
                            <option value={session.id} key={session.id}>
                              {session.cashRegister.name} ·{" "}
                              {session.cashRegister.code}
                            </option>
                          ))}
                        </select>
                        {!cashSessions.isLoading &&
                          !cashSessions.data?.length && (
                            <small>
                              Nenhuma sessão de caixa aberta nesta unidade.
                            </small>
                          )}
                      </label>
                      <label className="builder-field">
                        Meio de pagamento
                        <select
                          value={quickPayment.method}
                          disabled={!quickPayment.cashRegisterSessionId}
                          onChange={(event) => {
                            const method = event.target.value as PaymentMethod;
                            setQuickPayment({
                              ...quickPayment,
                              method,
                              receivedCents:
                                method === "CASH"
                                  ? quickPayment.receivedCents
                                  : null,
                            });
                            setQuickSaleError("");
                          }}
                        >
                          <option value="">Selecione o meio</option>
                          {configuredMethods.map((item) => (
                            <option value={item.method} key={item.method}>
                              {paymentMethodLabels[item.method]}
                              {item.operationFeePercent != null
                                ? ` · taxa ${Number(item.operationFeePercent).toLocaleString("pt-BR")}%`
                                : ""}
                            </option>
                          ))}
                        </select>
                        {quickPayment.cashRegisterSessionId &&
                          !configuredMethods.length && (
                            <small>
                              Este terminal não possui meios de pagamento
                              configurados.
                            </small>
                          )}
                      </label>
                      {quickPayment.method === "CASH" && (
                        <div className="quick-sale-cash">
                          <label className="builder-field">
                            Valor recebido
                            <MoneyInput
                                className="quick-sale-money"
                                value={quickPayment.receivedCents}
                                onChange={(receivedCents) => {
                                  setQuickPayment({
                                    ...quickPayment,
                                    receivedCents,
                                  });
                                  setQuickSaleError("");
                                }}
                              />
                          </label>
                          <div className="quick-sale-change">
                            <span>Troco</span>
                            <strong>
                              {quickPayment.receivedCents !== null &&
                              quickPayment.receivedCents >= totalCents
                                ? money((quickPayment.receivedCents - totalCents) / 100)
                                : "—"}
                            </strong>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {type === "DELIVERY" && (
                <div className="delivery-fields">
                  <label className="builder-field field-wide">
                    <MapPin size={15} /> Rua
                    <input {...register("street")} placeholder="Nome da rua" />
                    <FieldError message={errors.street?.message} />
                  </label>
                  <label className="builder-field">
                    Número
                    <input {...register("number")} placeholder="123" />
                    <FieldError message={errors.number?.message} />
                  </label>
                  <label className="builder-field">
                    Bairro
                    <input {...register("neighborhood")} placeholder="Bairro" />
                    <FieldError message={errors.neighborhood?.message} />
                  </label>
                  <label className="builder-field">
                    Cidade
                    <input {...register("city")} placeholder="Cidade" />
                    <FieldError message={errors.city?.message} />
                  </label>
                </div>
              )}
            </section>
            <section>
              <header>
                <span>
                  <PackageSearch size={18} />
                </span>
                <div>
                  <strong>2. Produtos</strong>
                  <small>Itens e variações do catálogo</small>
                </div>
              </header>
              <label className="product-picker-search">
                <Search size={17} />
                <input
                  value={productSearch}
                  onChange={(event) => setProductSearch(event.target.value)}
                  placeholder="Pesquisar por nome, SKU ou categoria"
                  aria-label="Buscar produtos"
                />
              </label>
              <div className="order-catalog-grid max-h-96 overflow-y-auto">
                {filteredProducts.map((product) => {
                  const variants = product.variants.filter(
                    (variant) => variant.active,
                  );
                  const count = (items ?? [])
                    .filter((item) => item.productId === product.id)
                    .reduce(
                      (sum, item) =>
                        sum + Number(item.quantity.replace(",", ".")),
                      0,
                    );
                  return (
                    <button
                      type="button"
                      className="order-catalog-product"
                      key={product.id}
                      onClick={() => selectProduct(product)}
                      disabled={isSubmitting}
                    >
                      <span className="order-catalog-product-icon">
                        <PackageSearch size={26} />
                        {count > 0 && <b>{count.toLocaleString("pt-BR")}</b>}
                      </span>
                      <small>{product.category?.name ?? "Sem categoria"}</small>
                      <strong>{product.name}</strong>
                      <span className="order-catalog-product-price">
                        {money(unitPriceCents(product, undefined, establishmentId) / 100)}
                        <Plus size={17} />
                      </span>
                      <small>
                        {[
                          variants.length
                            ? `${variants.length} ${variants.length === 1 ? "variação" : "variações"}`
                            : "",
                          selectableOptionGroups(product).some((group) => group.options.length)
                            ? "com adicionais"
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Clique para adicionar"}
                      </small>
                    </button>
                  );
                })}
              </div>
              {products.isLoading && (
                <div className="product-picker-status" role="status">
                  <LoaderCircle className="spin" size={20} /> Carregando
                  produtos...
                </div>
              )}
              {products.isError && (
                <div className="product-picker-status" role="alert">
                  Não foi possível carregar os produtos.{" "}
                  <button type="button" onClick={() => void products.refetch()}>
                    Tentar novamente
                  </button>
                </div>
              )}
              {!products.isLoading &&
                !products.isError &&
                !filteredProducts.length && (
                  <div className="product-picker-status">
                    Nenhum produto encontrado.
                  </div>
                )}
            </section>
            <label className="builder-field order-notes-field">
              Observações gerais <small>Opcional</small>
              <textarea
                {...register("notes")}
                placeholder="Informações para a cozinha ou atendimento"
              />
            </label>
          </div>
          <aside className="order-summary">
            <header>
              <ShoppingBasket size={19} />
              <strong>Carrinho</strong>
            </header>
            <div className="order-product-cards">
              {fields.map((field, index) => {
                const product = products.data?.find(
                  (item) => item.id === items?.[index]?.productId,
                );
                const variant = product?.variants.find(
                  (item) => item.id === items?.[index]?.productVariantId,
                );
                const itemTotal = items?.[index] ? lineParts(items[index]).total / 100 : 0;
                return (
                  <article className="order-product-card" key={field.id}>
                    <span className="order-product-card-icon">
                      <PackageSearch size={20} />
                    </span>
                    <div className="order-product-card-copy">
                      <strong>{product?.name ?? "Produto indisponível"}</strong>
                      <small>
                        {variant?.name ?? "Padrão"}
                        {product &&
                          selectedOptions(product, items?.[index]?.optionIds ?? []).map(
                            (option) => ` · + ${option.name}`,
                          )}
                        {items?.[index]?.notes
                          ? ` · ${items[index].notes}`
                          : ""}
                      </small>
                    </div>
                    <span className="order-product-card-quantity">
                      {items?.[index]?.quantity}×
                    </span>
                    <strong className="order-product-card-price">
                      {money(itemTotal)}
                    </strong>
                    <button
                      type="button"
                      className="edit-product-item"
                      onClick={() => openEditProductModal(index)}
                      aria-label={`Editar ${product?.name ?? "produto"}`}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="remove-product-item"
                      onClick={() => remove(index)}
                      aria-label={`Remover ${product?.name ?? "produto"}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </article>
                );
              })}
              {!fields.length && (
                <div className="order-products-empty">
                  <ShoppingBasket size={26} />
                  <strong>Nenhum produto adicionado</strong>
                  <span>Clique nos produtos ao lado para montar o pedido.</span>
                </div>
              )}
            </div>
            <FieldError message={errors.items?.message} />
            <dl>
              <div>
                <dt>Subtotal</dt>
                <dd>{money(subtotalCents / 100)}</dd>
              </div>
              <div>
                <dt>Adicionais</dt>
                <dd>{money(additionsCents / 100)}</dd>
              </div>
              <div>
                <dt>Descontos</dt>
                <dd>R$ 0,00</dd>
              </div>
              <div className="summary-total">
                <dt>Total</dt>
                <dd>{money(totalCents / 100)}</dd>
              </div>
            </dl>
            <button
              className="primary-button"
              disabled={
                isSubmitting ||
                !establishmentId ||
                !fields.length ||
                products.isLoading ||
                products.isError
              }
            >
              {isSubmitting ? (
                <>
                  <LoaderCircle className="spin" size={18} />{" "}
                  {quickSale ? quickPayment.method === 'PIX' ? 'Preparando Pix...' : "Concluindo venda..." : "Criando pedido..."}
                </>
              ) : (
                <>
                  {quickSale ? quickPayment.method === 'PIX' ? 'Gerar QR Code Pix' : "Concluir venda rápida" : "Confirmar pedido"}{" "}
                  {quickSale ? <Zap size={18} /> : <ShoppingBasket size={18} />}
                </>
              )}
            </button>
          </aside>
        </div>
      </form>
      {itemEditor && (
        <ProductItemModal
          key={`${itemEditor.product.id}-${itemEditor.index}`}
          product={itemEditor.product}
          establishmentId={establishmentId}
          initial={itemEditor.initial}
          editing={itemEditor.index !== null}
          onSave={saveItem}
          onClose={() => setItemEditor(null)}
        />
      )}
      {pixSale && <PixPaymentModal saleId={pixSale.id} establishmentId={establishmentId!} initialCashSessionId={quickPayment.cashRegisterSessionId}
        onClose={() => navigate(`/pedidos/${pixSale.orderId}`, { replace: true })}
        onFinalized={sale => {
          setPixSale(null);
          void invalidateAfter(client, 'saleChanged');
          setCompletedQuickSale({ orderId: sale.orderId, sequence: sale.sequence });
        }}/>}
      {completedQuickSale && (
        <div className="quick-sale-success-backdrop" role="presentation">
          <section
            className="quick-sale-success-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-sale-success-title"
          >
            <span className="quick-sale-success-icon">
              <CheckCircle2 size={28} />
            </span>
            <span className="eyebrow">Venda concluída</span>
            <h2 id="quick-sale-success-title">
              Venda #{String(completedQuickSale.sequence).padStart(4, "0")}{" "}
              realizada com sucesso
            </h2>
            <p>O pagamento foi registrado e o estoque atualizado.</p>
            <div>
              <button
                type="button"
                className="secondary-button"
                onClick={() =>
                  navigate(`/pedidos/${completedQuickSale.orderId}`)
                }
              >
                Ver detalhes
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={startAnotherQuickSale}
              >
                <Zap size={17} /> Fazer outra venda
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
