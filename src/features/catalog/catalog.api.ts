import { apiRequest } from "../../lib/api";
import { catalogScope, localProducts, updateLocalProduct, expireLocalCatalog, type ProductFilters } from "./catalog-local";
import type { CatalogOption, Category, OptionGroup, Product, ProductVariant } from "./catalog.types";
export const createProductVariant = (productId: string, input: {
  name: string;
  sku?: string;
  barcode?: string;
  priceAdjustment: string;
  active: boolean;
}) => mutateVariant(productId, () => apiRequest<ProductVariant>(`/v1/products/${productId}/variants`, {
  method: 'POST',
  body: JSON.stringify(input),
}));
export const listProducts = (input: ProductFilters = {}, force = false) => localProducts(input, force);
export const getProduct = (id: string) =>
  apiRequest<Product>(`/v1/products/${id}`);
export type UpdateProductInput = Partial<{
  name: string;
  categoryId: string | null;
  description: string | null;
  sku: string | null;
  barcode: string | null;
  basePrice: number;
  costPrice: number | null;
  type: Product['type'];
  active: boolean;
  trackInventory: boolean;
}>;
export const updateProduct = (id: string, input: UpdateProductInput) =>
  mutateProduct(() => apiRequest<Product>(`/v1/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  }));
export const listCategories = (search?: string) =>
  apiRequest<Category[]>(
    `/v1/categories${search ? `?search=${encodeURIComponent(search)}` : ""}`,
  );
export const listOptionGroups = (includeInactive = false) =>
  apiRequest<OptionGroup[]>(`/v1/products/option-groups${includeInactive ? '?includeInactive=true' : ''}`);
export type OptionGroupInput = { name: string; minSelections: number; maxSelections: number; required: boolean; active: boolean };
export type OptionInput = { name: string; price: string; active: boolean; sortOrder: number };
export const createOptionGroup = (input: OptionGroupInput & { companyId?: string }) =>
  apiRequest<OptionGroup>('/v1/products/option-groups', { method: 'POST', body: JSON.stringify(input) });
export const updateOptionGroup = (id: string, input: Partial<OptionGroupInput>) =>
  apiRequest<OptionGroup>(`/v1/products/option-groups/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
export const createOption = (groupId: string, input: OptionInput) =>
  apiRequest<CatalogOption>(`/v1/products/option-groups/${groupId}/options`, { method: 'POST', body: JSON.stringify(input) });
export const updateOption = (groupId: string, id: string, input: Partial<OptionInput>) =>
  apiRequest<CatalogOption>(`/v1/products/option-groups/${groupId}/options/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
export type CategoryInput = { name: string; description?: string; sortOrder: number; companyId?: string };
export const createCategory = (input: CategoryInput) => apiRequest<Category>('/v1/categories', {
  method: 'POST', body: JSON.stringify(input),
});
export const updateCategory = (id: string, input: Partial<Omit<CategoryInput, 'companyId' | 'description'>> & { description?: string | null; active?: boolean }) =>
  apiRequest<Category>(`/v1/categories/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
export const deleteCategory = (id: string) => apiRequest<void>(`/v1/categories/${id}`, { method: 'DELETE' });
export const createProduct = (input: {
  categoryId?: string;
  name: string;
  description?: string;
  sku?: string;
  barcode?: string;
  basePrice: number;
  costPrice?: number;
  type: "STANDARD" | "COMBO";
  active: boolean;
  trackInventory: boolean;
  companyId: string;
}) =>
  mutateProduct(() => apiRequest<Product>("/v1/products", {
    method: "POST",
    body: JSON.stringify(input),
  }));

async function mutateProduct(request: () => Promise<Product>) {
  const scope = catalogScope();
  const product = await request();
  await updateLocalProduct(scope, product);
  return product;
}
async function mutateVariant(productId: string, request: () => Promise<ProductVariant>) {
  const scope = catalogScope();
  const variant = await request();
  await expireLocalCatalog(scope);
  if (catalogScope() === scope) {
    try { await updateLocalProduct(scope, await getProduct(productId)); }
    catch { /* Creation succeeded; the next synchronization will update the cache. */ }
  }
  return variant;
}
