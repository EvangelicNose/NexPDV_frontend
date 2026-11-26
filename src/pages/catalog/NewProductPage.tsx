import { catalogScope } from "../../features/catalog/catalog-local";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Barcode,
  Boxes,
  ImagePlus,
  LoaderCircle,
  PackagePlus,
  Tags,
} from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/auth/auth-context";
import {
  createProduct,
  listCategories,
  updateProduct,
  type UpdateProductInput,
} from "../../features/catalog/catalog.api";
import type { Product } from "../../features/catalog/catalog.types";
import {
  productFormSchema,
  type ProductForm,
} from "../../features/catalog/product-form.schema";
import { ApiError } from "../../lib/api";
import { queryRoots } from "../../lib/query-keys";
import { BackLink } from "../../components/ui/BackLink";
import { PageHeading } from "../../components/layout/PageHeading";
import { FormField } from "../../components/ui/FormField";
import { ToggleField } from "../../components/ui/ToggleField";
import { MoneyInput } from "../../components/ui/MoneyInput";
import { centsToDecimal, decimalToCents } from "../../lib/money";


export function NewProductPage() {
  return <ProductEditor />;
}

export function ProductEditor({ product }: { product?: Product }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const categories = useQuery({
    queryKey: ["categories", catalogScope()],
    queryFn: () => listCategories(),
  });
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProductForm>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: product?.name ?? "",
      categoryId: product?.category?.id ?? "",
      type: product?.type ?? "STANDARD",
      description: product?.description ?? "",
      sku: product?.sku ?? "",
      barcode: product?.barcode ?? "",
      basePrice: decimalToCents(product?.basePrice),
      costPrice: decimalToCents(product?.costPrice),
      active: product?.active ?? true,
      trackInventory: product?.trackInventory ?? false,
    },
  });

  const submit = handleSubmit(async (values) => {
    if (!session?.company?.id) return;
    try {
      if (product) {
        const original = {
          name: product.name,
          categoryId: product.category?.id ?? null,
          description: product.description ?? null,
          sku: product.sku ?? null,
          barcode: product.barcode ?? null,
          basePrice: decimalToCents(product.basePrice),
          costPrice: decimalToCents(product.costPrice),
          type: product.type,
          active: product.active,
          trackInventory: product.trackInventory,
        };
        const next = {
          name: values.name.trim(),
          categoryId: values.categoryId || null,
          description: values.description.trim() || null,
          sku: values.sku.trim() || null,
          barcode: values.barcode.trim() || null,
          basePrice: values.basePrice,
          costPrice: values.costPrice,
          type: values.type,
          active: values.active,
          trackInventory: values.trackInventory,
        };
        const diff = Object.fromEntries(
          Object.entries(next).filter(
            ([key, value]) => value !== original[key as keyof typeof original],
          ),
        ) as Partial<typeof next>;
        // Prices are compared in cents and sent to the API in reais.
        const changes: UpdateProductInput = {
          ...diff,
          ...(diff.basePrice != null && { basePrice: Number(centsToDecimal(diff.basePrice)) }),
          ...("costPrice" in diff && { costPrice: diff.costPrice == null ? null : Number(centsToDecimal(diff.costPrice)) }),
        } as UpdateProductInput;
        if (Object.keys(changes).length) {
          const updated = await updateProduct(product.id, changes);
          queryClient.setQueryData(["product", product.id], updated);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["products", catalogScope()] }),
            queryClient.invalidateQueries({ queryKey: [queryRoots.stock] }),
          ]);
        }
        navigate(`/catalogo/produtos/${product.id}`, { replace: true });
        return;
      }
      const created = await createProduct({
        companyId: session.company.id,
        name: values.name.trim(),
        ...(values.categoryId && { categoryId: values.categoryId }),
        ...(values.description.trim() && {
          description: values.description.trim(),
        }),
        ...(values.sku.trim() && { sku: values.sku.trim() }),
        ...(values.barcode.trim() && { barcode: values.barcode.trim() }),
        basePrice: Number(centsToDecimal(values.basePrice!)),
        ...(values.costPrice !== null && { costPrice: Number(centsToDecimal(values.costPrice)) }),
        type: values.type,
        active: values.active,
        trackInventory: values.trackInventory,
      });
      await queryClient.invalidateQueries({ queryKey: ["products", catalogScope()] });
      navigate(`/catalogo/produtos/${created.id}`, { replace: true });
    } catch (reason) {
      setError("root.serverError", {
        message:
          reason instanceof ApiError
            ? reason.message
            : `Não foi possível ${product ? "salvar" : "criar"} o produto.`,
      });
    }
  });

  return (
    <form className="product-editor page-enter" onSubmit={submit} noValidate>
      <BackLink to={product ? `/catalogo/produtos/${product.id}` : "/catalogo"}>
        {product ? "Voltar ao produto" : "Voltar ao catálogo"}
      </BackLink>
      <PageHeading
        eyebrow={product ? "Catálogo" : "Cadastro"}
        title={product ? "Editar produto" : "Novo produto"}
        description={
          product
            ? "Atualize os dados comerciais e as configurações do produto."
            : "Preencha os dados comerciais e configure como o item será vendido."
        }
      />
      {errors.root?.serverError && (
        <div className="form-error product-form-error" role="alert">
          {errors.root.serverError.message}
        </div>
      )}
      <fieldset
        disabled={isSubmitting}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <div className="product-editor-grid">
          <div className="product-editor-main">
            <section className="catalog-panel">
              <header>
                <div>
                  <span className="panel-kicker">Informações básicas</span>
                  <h2>Dados do produto</h2>
                </div>
              </header>
              <div className="product-form-grid">
                <FormField
                  className="product-field"
                  label="Nome do produto"
                  error={errors.name?.message}
                  wide
                >
                  <input
                    {...register("name")}
                    placeholder="Ex.: Hambúrguer artesanal"
                    autoFocus
                  />
                </FormField>
                <FormField
                  className="product-field"
                  label="Categoria"
                  error={errors.categoryId?.message}
                >
                  <select
                    {...register("categoryId")}
                    disabled={categories.isLoading || categories.isError}
                  >
                    <option value="">Sem categoria</option>
                    {product?.category &&
                      !(categories.data ?? []).some(
                        (item) => item.id === product.category?.id,
                      ) && (
                        <option value={product.category.id}>
                          {product.category.name}
                        </option>
                      )}
                    {(categories.data ?? [])
                      .filter(
                        (item) =>
                          item.active || item.id === product?.category?.id,
                      )
                      .map((item) => (
                        <option value={item.id} key={item.id}>
                          {item.name}
                          {!item.active ? " (inativa)" : ""}
                        </option>
                      ))}
                  </select>
                  {categories.isError && (
                    <small className="field-error">
                      Não foi possível carregar as categorias.{" "}
                      <button
                        type="button"
                        onClick={() => void categories.refetch()}
                      >
                        Tentar novamente
                      </button>
                    </small>
                  )}
                </FormField>
                <FormField className="product-field" label="Tipo" error={errors.type?.message}>
                  <select {...register("type")}>
                    <option value="STANDARD">Produto padrão</option>
                    <option value="COMBO">Combo</option>
                  </select>
                </FormField>
                <FormField
                  className="product-field"
                  label="Descrição"
                  error={errors.description?.message}
                  wide
                  optional
                >
                  <textarea
                    {...register("description")}
                    placeholder="Descreva o produto para a equipe e clientes"
                  />
                </FormField>
              </div>
            </section>
            <section className="catalog-panel">
              <header>
                <div>
                  <span className="panel-kicker">Identificação</span>
                  <h2>Códigos e estoque</h2>
                </div>
              </header>
              <div className="product-form-grid">
                <FormField className="product-field" label="SKU" error={errors.sku?.message} optional>
                  <div className="input-with-icon">
                    <Tags size={16} />
                    <input {...register("sku")} placeholder="SKU-001" />
                  </div>
                </FormField>
                <FormField
                  className="product-field"
                  label="Código de barras"
                  error={errors.barcode?.message}
                  optional
                >
                  <div className="input-with-icon">
                    <Barcode size={16} />
                    <input
                      {...register("barcode")}
                      placeholder="7890000000000"
                      inputMode="numeric"
                    />
                  </div>
                </FormField>
                <ToggleField
                  className="toggle-row field-wide"
                  title="Controlar estoque"
                  description="Movimentar o saldo deste produto nas vendas."
                  {...register("trackInventory")}
                />
                <ToggleField
                  className="toggle-row field-wide"
                  title="Produto ativo"
                  description="Disponibilizar o produto para venda e novos pedidos."
                  {...register("active")}
                />
              </div>
            </section>
          </div>
          <aside className="product-editor-side">
            <section className="catalog-panel product-image-upload disabled-upload">
              <ImagePlus size={28} />
              <strong>Imagem do produto</strong>
              <span>O backend ainda não possui upload de imagens.</span>
              <button type="button" disabled>
                Selecionar imagem
              </button>
            </section>
            <section className="catalog-panel">
              <header>
                <div>
                  <span className="panel-kicker">Preço base</span>
                  <h2>Valores do produto</h2>
                </div>
              </header>
              <FormField
                  className="product-field"
                label="Valor de venda"
                error={errors.basePrice?.message}
              >
                <Controller
                  control={control}
                  name="basePrice"
                  render={({ field }) => <MoneyInput className="price-editor" ref={field.ref} name={field.name} onBlur={field.onBlur} value={field.value} onChange={field.onChange} />}
                />
              </FormField>
              <FormField
                  className="product-field"
                label="Custo"
                error={errors.costPrice?.message}
                optional
              >
                <Controller
                  control={control}
                  name="costPrice"
                  render={({ field }) => <MoneyInput className="price-editor cost-price-editor" ref={field.ref} name={field.name} onBlur={field.onBlur} value={field.value} onChange={field.onChange} />}
                />
              </FormField>
              <button
                className="primary-button"
                disabled={isSubmitting || !session?.company?.id}
              >
                {isSubmitting ? (
                  <>
                    <LoaderCircle className="spin" size={18} /> Salvando
                    produto...
                  </>
                ) : (
                  <>
                    <PackagePlus size={18} />{" "}
                    {product ? "Salvar alterações" : "Salvar produto"}
                  </>
                )}
              </button>
              {product && (
                <Link
                  className="back-link"
                  to={`/catalogo/produtos/${product.id}`}
                  style={{ marginTop: 15 }}
                >
                  Cancelar edição
                </Link>
              )}
            </section>
            <div className="editor-hint">
              <Boxes size={18} />
              <span>
                Variações, adicionais e preços por unidade poderão ser
                configurados nos detalhes após salvar.
              </span>
            </div>
          </aside>
        </div>
      </fieldset>
    </form>
  );
}
