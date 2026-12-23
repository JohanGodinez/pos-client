/**
 * CRUD de catálogo de `pos-api`: categorías, marcas, productos, variantes y
 * códigos de barras.
 *
 * Los importes (`basePrice`, `cost`, `price`, `taxRate`) viajan y llegan como
 * cadenas decimales: aquí no se convierten a `number`.
 */
import { apiRequest, toQueryString } from "./client";

/* -------------------------------------------------------------------------- */
/* Tipos                                                                      */
/* -------------------------------------------------------------------------- */

export type ProductStatus = "active" | "draft" | "archived";

export interface Category {
  id: string;
  name: string;
  code: string;
  parentId: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Brand {
  id: string;
  name: string;
  code: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Producto tal como llega en el listado (sin variantes ni códigos de barras). */
export interface ProductSummary {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  brandId: string | null;
  status: ProductStatus;
  /** Importe decimal no nulo (`NUMERIC NOT NULL DEFAULT '0.00'`). */
  basePrice: string;
  /** Importe decimal no nulo (`NUMERIC NOT NULL DEFAULT '0.00'`). */
  cost: string;
  taxRate: string;
  unit: string;
  trackLots: boolean;
  trackSerials: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Variant {
  id: string;
  productId: string;
  sku: string;
  name: string;
  /** Atributos clave/valor (por ejemplo `{ color: "Rojo", talla: "M" }`). */
  attributes: Record<string, string>;
  /** Importe decimal no nulo. */
  price: string;
  /** Importe decimal no nulo. */
  cost: string;
  active: boolean;
}

export interface Barcode {
  id: string;
  productId: string;
  variantId: string | null;
  code: string;
  isPrimary: boolean;
}

/** Producto del detalle: incluye variantes y códigos de barras. */
export interface Product extends ProductSummary {
  variants: Variant[];
  barcodes: Barcode[];
}

export interface CategoryListResponse {
  items: Category[];
  total: number;
}

export interface BrandListResponse {
  items: Brand[];
  total: number;
}

export interface ProductListResponse {
  items: ProductSummary[];
  total: number;
  page: number;
  pageSize: number;
}

/* -------------------------------------------------------------------------- */
/* Entradas                                                                   */
/* -------------------------------------------------------------------------- */

export interface CategoryInput {
  name: string;
  code: string;
  parentId: string | null;
  active: boolean;
}

export interface BrandInput {
  name: string;
  code: string;
  active: boolean;
}

export interface ProductInput {
  sku: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  brandId: string | null;
  status: ProductStatus;
  /** Importe decimal no nulo; vacío en el formulario se envía como "0.00". */
  basePrice: string;
  /** Importe decimal no nulo; vacío en el formulario se envía como "0.00". */
  cost: string;
  taxRate: string;
  unit: string;
  trackLots: boolean;
  trackSerials: boolean;
}

export interface VariantInput {
  sku: string;
  name: string;
  attributes: Record<string, string>;
  /** Importe decimal no nulo; vacío en el formulario se envía como "0.00". */
  price: string;
  /** Importe decimal no nulo; vacío en el formulario se envía como "0.00". */
  cost: string;
  active: boolean;
}

export interface BarcodeInput {
  code: string;
  isPrimary: boolean;
  variantId: string | null;
}

/* -------------------------------------------------------------------------- */
/* Filtros                                                                    */
/* -------------------------------------------------------------------------- */

export interface CategoryFilters {
  search?: string;
  active?: boolean;
}

export interface BrandFilters {
  search?: string;
  active?: boolean;
}

export interface ProductFilters {
  search?: string;
  categoryId?: string;
  brandId?: string;
  status?: ProductStatus;
  page?: number;
  pageSize?: number;
}

/* -------------------------------------------------------------------------- */
/* Categorías                                                                 */
/* -------------------------------------------------------------------------- */

export function listCategories(
  filters: CategoryFilters = {},
  signal?: AbortSignal,
): Promise<CategoryListResponse> {
  return apiRequest<CategoryListResponse>(
    `/catalog/categories${toQueryString({
      search: filters.search,
      active: filters.active,
    })}`,
    { signal },
  );
}

export function getCategory(
  id: string,
  signal?: AbortSignal,
): Promise<Category> {
  return apiRequest<Category>(`/catalog/categories/${id}`, { signal });
}

export function createCategory(input: CategoryInput): Promise<Category> {
  return apiRequest<Category>("/catalog/categories", {
    method: "POST",
    json: input,
  });
}

export function updateCategory(
  id: string,
  input: Partial<CategoryInput>,
): Promise<Category> {
  return apiRequest<Category>(`/catalog/categories/${id}`, {
    method: "PATCH",
    json: input,
  });
}

/** 204; el servidor responde 409 si la categoría tiene productos. */
export function deleteCategory(id: string): Promise<void> {
  return apiRequest<void>(`/catalog/categories/${id}`, { method: "DELETE" });
}

/* -------------------------------------------------------------------------- */
/* Marcas                                                                     */
/* -------------------------------------------------------------------------- */

export function listBrands(
  filters: BrandFilters = {},
  signal?: AbortSignal,
): Promise<BrandListResponse> {
  return apiRequest<BrandListResponse>(
    `/catalog/brands${toQueryString({
      search: filters.search,
      active: filters.active,
    })}`,
    { signal },
  );
}

export function getBrand(id: string, signal?: AbortSignal): Promise<Brand> {
  return apiRequest<Brand>(`/catalog/brands/${id}`, { signal });
}

export function createBrand(input: BrandInput): Promise<Brand> {
  return apiRequest<Brand>("/catalog/brands", {
    method: "POST",
    json: input,
  });
}

export function updateBrand(
  id: string,
  input: Partial<BrandInput>,
): Promise<Brand> {
  return apiRequest<Brand>(`/catalog/brands/${id}`, {
    method: "PATCH",
    json: input,
  });
}

/** 204; el servidor responde 409 si la marca tiene productos. */
export function deleteBrand(id: string): Promise<void> {
  return apiRequest<void>(`/catalog/brands/${id}`, { method: "DELETE" });
}

/* -------------------------------------------------------------------------- */
/* Productos                                                                  */
/* -------------------------------------------------------------------------- */

export function listProducts(
  filters: ProductFilters = {},
  signal?: AbortSignal,
): Promise<ProductListResponse> {
  return apiRequest<ProductListResponse>(
    `/catalog/products${toQueryString({
      search: filters.search,
      categoryId: filters.categoryId,
      brandId: filters.brandId,
      status: filters.status,
      page: filters.page,
      pageSize: filters.pageSize,
    })}`,
    { signal },
  );
}

export function getProduct(id: string, signal?: AbortSignal): Promise<Product> {
  return apiRequest<Product>(`/catalog/products/${id}`, { signal });
}

export function createProduct(input: ProductInput): Promise<Product> {
  return apiRequest<Product>("/catalog/products", {
    method: "POST",
    json: input,
  });
}

export function updateProduct(
  id: string,
  input: Partial<ProductInput>,
): Promise<Product> {
  return apiRequest<Product>(`/catalog/products/${id}`, {
    method: "PATCH",
    json: input,
  });
}

export function deleteProduct(id: string): Promise<void> {
  return apiRequest<void>(`/catalog/products/${id}`, { method: "DELETE" });
}

/* -------------------------------------------------------------------------- */
/* Variantes                                                                  */
/* -------------------------------------------------------------------------- */

export function createVariant(
  productId: string,
  input: VariantInput,
): Promise<Variant> {
  return apiRequest<Variant>(`/catalog/products/${productId}/variants`, {
    method: "POST",
    json: input,
  });
}

export function updateVariant(
  productId: string,
  variantId: string,
  input: Partial<VariantInput>,
): Promise<Variant> {
  return apiRequest<Variant>(
    `/catalog/products/${productId}/variants/${variantId}`,
    { method: "PATCH", json: input },
  );
}

export function deleteVariant(
  productId: string,
  variantId: string,
): Promise<void> {
  return apiRequest<void>(
    `/catalog/products/${productId}/variants/${variantId}`,
    { method: "DELETE" },
  );
}

/* -------------------------------------------------------------------------- */
/* Códigos de barras                                                          */
/* -------------------------------------------------------------------------- */

export function createBarcode(
  productId: string,
  input: BarcodeInput,
): Promise<Barcode> {
  return apiRequest<Barcode>(`/catalog/products/${productId}/barcodes`, {
    method: "POST",
    json: input,
  });
}

export function deleteBarcode(
  productId: string,
  barcodeId: string,
): Promise<void> {
  return apiRequest<void>(
    `/catalog/products/${productId}/barcodes/${barcodeId}`,
    { method: "DELETE" },
  );
}
