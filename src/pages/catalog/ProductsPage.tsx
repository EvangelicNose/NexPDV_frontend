import { catalogScope } from "../../features/catalog/catalog-local";
import { useQuery } from "@tanstack/react-query";
import {
  Box,
  ChevronRight,
  PackageSearch,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "../../features/auth/auth-context";
import { Link } from "react-router-dom";
import {
  listCategories,
  listProducts,
} from "../../features/catalog/catalog.api";
import { SearchInput } from "../../components/ui/SearchInput";
import { EmptyState, LoadingState } from "../../components/ui/States";
const money = (value: string) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(value),
  );
export function ProductsPage() {
  useAuth();
  const [syncError, setSyncError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("");
  const products = useQuery({
    queryKey: ["products", catalogScope(), categoryId, status, searchTerm],
    queryFn: () =>
      listProducts({
        search: searchTerm || undefined,
        categoryId: categoryId || undefined,
        active: status ? status === "active" : undefined,
      }),
  });
  const categories = useQuery({
    queryKey: ["categories", catalogScope()],
    queryFn: () => listCategories(),
  });
  const filtered = products.data ?? [];
  return (
    <section>
      <div className="catalog-filters">
        <SearchInput
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar nome, SKU ou código de barras"
        />
        <select
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
        >
          <option value="">Todas as categorias</option>
          {(categories.data ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">Todos os status</option>
          <option value="active">Ativos</option>
          <option value="inactive">Inativos</option>
        </select>
        <button disabled={syncing} aria-label="Atualizar catálogo" onClick={async () => {
          setSyncing(true);
          setSyncError("");
          try { await listProducts({}, true); await products.refetch(); }
          catch { setSyncError("Não foi possível atualizar o catálogo. Os produtos locais continuam disponíveis."); }
          finally { setSyncing(false); }
        }}>
          <RefreshCw size={17} className={products.isFetching || syncing ? "spin" : ""} />
        </button>
      </div>
      {syncError && <div className="form-error" role="alert">{syncError}</div>}
      <div className="product-catalog-grid">
        {filtered.map((product) => (
          <Link
            className="catalog-product-card"
            to={`/catalogo/produtos/${product.id}`}
            key={product.id}
          >
            <div className="product-card-image">
              <PackageSearch size={26} />
              <span className={product.active ? "active" : "inactive"}>
                {product.active ? "Ativo" : "Inativo"}
              </span>
            </div>
            <div className="product-card-body">
              <small>{product.category?.name ?? "Sem categoria"}</small>
              <h2>{product.name}</h2>
              <p>{product.description ?? "Sem descrição cadastrada."}</p>
              <div>
                <strong>{money(product.basePrice)}</strong>
                <span>
                  {product.variants.length}{" "}
                  {product.variants.length === 1 ? "variação" : "variações"}
                </span>
                <ChevronRight size={17} />
              </div>
            </div>
          </Link>
        ))}
      </div>
      {products.isLoading && (
        <LoadingState label="Carregando produtos..." />
      )}
      {products.isError && (
        <EmptyState role="alert" title="Não foi possível pesquisar os produtos">
          <button type="button" onClick={() => void products.refetch()}>
            Tentar novamente
          </button>
        </EmptyState>
      )}
      {!products.isLoading && !products.isError && !filtered.length && (
        <EmptyState
          icon={Box}
          iconSize={32}
          title="Nenhum produto encontrado"
          description="Ajuste os filtros ou cadastre o primeiro produto."
        />
      )}
    </section>
  );
}
