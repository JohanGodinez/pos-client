/**
 * Endpoints de inventario de `pos-api`: almacenes, saldos, kardex y ajustes
 * manuales.
 *
 * Cantidades (`numeric(12, 3)`) e importes (`numeric(12, 2)`) viajan y llegan
 * siempre como cadenas decimales: aquí nunca se convierten a `number`.
 */
import { getProduct, listProducts } from "./catalog";
import { apiRequest, toQueryString } from "./client";
import { formatQuantity } from "../format";

/* -------------------------------------------------------------------------- */
/* Tipos                                                                      */
/* -------------------------------------------------------------------------- */

export type StockMovementType = "in" | "out" | "adjustment";

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWarehouseInput {
  code: string;
  name: string;
  active?: boolean;
}

export interface UpdateWarehouseInput {
  code?: string;
  name?: string;
  active?: boolean;
}

export interface StockBalance {
  id: string;
  variantId: string;
  warehouseId: string;
  /** Cadena decimal `numeric(12, 3)`. */
  quantity: string;
  /** Umbral mínimo de reposición (`numeric(12, 3)`). */
  minStock: string;
  /** Costo promedio ponderado (`numeric(12, 2)`). */
  averageCost: string;
  updatedAt: string;
}

export interface ListValuationFilters {
  warehouseId?: string;
}

export interface StockValuationItem {
  id: string;
  variantId: string;
  warehouseId: string;
  quantity: string;
  averageCost: string;
  totalValue: string;
  updatedAt: string;
}

export interface StockValuationReport {
  warehouseId: string | null;
  totalVariants: number;
  totalUnits: string;
  totalValue: string;
  items: StockValuationItem[];
}

export interface SetMinStockInput {
  variantId: string;
  warehouseId: string;
  /** Cadena decimal `numeric(12, 3)` mayor o igual a cero. */
  minStock: string;
}

export type StockAlertStatus = "negative" | "out_of_stock" | "low_stock";

export interface StockAlert {
  id: string;
  variantId: string;
  warehouseId: string;
  quantity: string;
  minStock: string;
  /** Faltante respecto al mínimo (o a 0 si el saldo es negativo). */
  deficit: string;
  status: StockAlertStatus;
  updatedAt: string;
}

export interface ListAlertsFilters {
  warehouseId?: string;
}

export interface StockMovement {
  id: string;
  variantId: string;
  warehouseId: string;
  type: StockMovementType;
  /** Cantidad con signo (`numeric(12, 3)`): negativa en salidas. */
  quantity: string;
  /** Saldo resultante tras el movimiento (`numeric(12, 3)`). */
  balanceAfter: string;
  /** Costo unitario (`numeric(12, 2)`) o `null` si no aplica. */
  unitCost: string | null;
  reason: string | null;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: string;
}

export interface ListWarehousesFilters {
  active?: boolean;
}

export interface ListBalancesFilters {
  warehouseId?: string;
  variantId?: string;
}

export interface ListMovementsFilters {
  warehouseId?: string;
  variantId?: string;
  limit?: number;
}

export interface CreateAdjustmentInput {
  variantId: string;
  warehouseId: string;
  type: StockMovementType;
  /** Positiva para `in`/`out`; con signo y distinta de cero para `adjustment`. */
  quantity: string;
  /** Cadena decimal `numeric(12, 2)` opcional. */
  unitCost?: string;
  reason: string;
  referenceType?: string;
  referenceId?: string;
  lotNumber?: string;
  expiresAt?: string;
  serialNumbers?: string[];
}

export type StockLotExpiryStatus = "expired" | "expiring_soon" | "ok" | "none";

export interface StockLot {
  id: string;
  variantId: string;
  warehouseId: string;
  lotNumber: string;
  expiresAt: string | null;
  quantity: string;
  expiryStatus: StockLotExpiryStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ListLotsFilters {
  warehouseId?: string;
  variantId?: string;
  onlyAvailable?: boolean;
  expiringWithinDays?: number;
}

export type StockSerialStatus = "available" | "sold" | "adjusted_out";

export interface StockSerial {
  id: string;
  variantId: string;
  warehouseId: string;
  serialNumber: string;
  status: StockSerialStatus;
  lotId: string | null;
  lastMovementId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListSerialsFilters {
  warehouseId?: string;
  variantId?: string;
  status?: StockSerialStatus;
  search?: string;
  limit?: number;
}

export type StockTransferStatus = "in_transit" | "received" | "cancelled";

export interface StockTransferLine {
  id: string;
  variantId: string;
  /** Cadena decimal `numeric(12, 3)`. */
  quantity: string;
}

export interface StockTransfer {
  id: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  status: StockTransferStatus;
  notes: string | null;
  cancelReason: string | null;
  dispatchedAt: string;
  receivedAt: string | null;
  cancelledAt: string | null;
  updatedAt: string;
  lines: StockTransferLine[];
}

export interface ListTransfersFilters {
  warehouseId?: string;
  status?: StockTransferStatus;
  limit?: number;
}

export interface CreateTransferLineInput {
  variantId: string;
  quantity: string;
}

export interface CreateTransferInput {
  fromWarehouseId: string;
  toWarehouseId: string;
  notes?: string;
  lines: CreateTransferLineInput[];
}

export interface CancelTransferInput {
  reason: string;
}

export type StockCountType = "full" | "cycle";
export type StockCountStatus = "open" | "closed" | "cancelled";

export interface StockCountLine {
  id: string;
  variantId: string;
  expectedQuantity: string;
  countedQuantity: string | null;
  difference: string | null;
}

export interface StockCount {
  id: string;
  warehouseId: string;
  type: StockCountType;
  status: StockCountStatus;
  notes: string | null;
  cancelReason: string | null;
  startedAt: string;
  closedAt: string | null;
  cancelledAt: string | null;
  updatedAt: string;
  lines: StockCountLine[];
}

export interface ListCountsFilters {
  warehouseId?: string;
  status?: StockCountStatus;
  type?: StockCountType;
  limit?: number;
}

export interface CreateCountInput {
  warehouseId: string;
  type: StockCountType;
  notes?: string;
  variantIds?: string[];
}

export interface UpsertCountLineInput {
  variantId: string;
  countedQuantity: string;
}

export interface UpsertCountLinesInput {
  lines: UpsertCountLineInput[];
}

export interface CancelCountInput {
  reason: string;
}

/** Información de catálogo asociada a una variante para mostrar en tablas y filtros. */
export interface VariantCatalogEntry {
  variantId: string;
  variantSku: string;
  variantName: string;
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  cost: string;
  active: boolean;
  trackLots: boolean;
  trackSerials: boolean;
}

/* -------------------------------------------------------------------------- */
/* Validación y formato de cadenas decimales de cantidad                      */
/* -------------------------------------------------------------------------- */

const POSITIVE_QUANTITY_PATTERN = /^\d{1,9}(\.\d{1,3})?$/;
const SIGNED_QUANTITY_PATTERN = /^-?\d{1,9}(\.\d{1,3})?$/;
const ANY_DECIMAL_PATTERN = /^[+-]?\d+(\.\d+)?$/;
const NON_ZERO_DIGIT_PATTERN = /[1-9]/;
const EMPTY_VALUE = "—";
const MINUS_SIGN = "\u2212";

/**
 * Signo de una cadena decimal sin convertirla a `number`.
 * Devuelve `null` si el texto no es una cadena decimal válida.
 */
export function getDecimalSign(value: string): -1 | 0 | 1 | null {
  const trimmed = value.trim();
  if (!ANY_DECIMAL_PATTERN.test(trimmed)) {
    return null;
  }

  const isNegative = trimmed.startsWith("-");
  const magnitude = trimmed.replace(/^[+-]/, "");
  if (!NON_ZERO_DIGIT_PATTERN.test(magnitude)) {
    return 0;
  }

  return isNegative ? -1 : 1;
}

/**
 * Valida una cantidad de inventario con las mismas reglas que
 * `createAdjustmentSchema` en `pos-api` (`numeric(12, 3)`), sin usar `number`.
 */
export function validateStockQuantity(
  value: string,
  type: StockMovementType,
): string | null {
  const raw = value.trim();
  if (raw === "") {
    return "Introduce la cantidad.";
  }

  const isAdjustment = type === "adjustment";
  const pattern = isAdjustment
    ? SIGNED_QUANTITY_PATTERN
    : POSITIVE_QUANTITY_PATTERN;

  if (!pattern.test(raw)) {
    return isAdjustment
      ? "La cantidad debe ser un decimal con signo de hasta 9 enteros y 3 decimales."
      : "La cantidad debe ser un decimal positivo de hasta 9 enteros y 3 decimales.";
  }

  const sign = getDecimalSign(raw);
  if (isAdjustment && sign === 0) {
    return "La cantidad del ajuste debe ser distinta de cero.";
  }
  if (!isAdjustment && sign !== 1) {
    return "La cantidad debe ser mayor que cero.";
  }

  return null;
}

/**
 * Valida un stock mínimo (`numeric(12, 3)`, mayor o igual a cero) sin usar `number`.
 */
export function validateMinStock(value: string): string | null {
  const raw = value.trim();
  if (raw === "") {
    return "Introduce el stock mínimo (usa 0 para desactivar la alerta).";
  }

  if (!POSITIVE_QUANTITY_PATTERN.test(raw)) {
    return "El stock mínimo debe ser un decimal mayor o igual a cero con hasta 9 enteros y 3 decimales.";
  }

  return null;
}

/**
 * Formatea una cantidad con signo (`+`, `−` U+2212 o sin signo para cero) sin
 * usar aritmética `number` para determinar el signo.
 */
export function formatSignedQuantity(value: string, decimals = 3): string {
  const sign = getDecimalSign(value);
  if (sign === null) {
    return EMPTY_VALUE;
  }

  if (sign === 0) {
    return formatQuantity("0", decimals);
  }

  const magnitude = value.trim().replace(/^[+-]/, "");
  const formatted = formatQuantity(magnitude, decimals);
  if (formatted === EMPTY_VALUE) {
    return EMPTY_VALUE;
  }

  return `${sign < 0 ? MINUS_SIGN : "+"}${formatted}`;
}

/** Acorta un UUID para mostrarlo como respaldo cuando no está en catálogo. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

/* -------------------------------------------------------------------------- */
/* Peticiones HTTP                                                            */
/* -------------------------------------------------------------------------- */

export function listWarehouses(
  filters: ListWarehousesFilters = {},
  signal?: AbortSignal,
): Promise<Warehouse[]> {
  return apiRequest<Warehouse[]>(
    `/inventory/warehouses${toQueryString({ active: filters.active })}`,
    { signal },
  );
}

export function createWarehouse(
  input: CreateWarehouseInput,
): Promise<Warehouse> {
  return apiRequest<Warehouse>("/inventory/warehouses", {
    method: "POST",
    json: input,
  });
}

export function updateWarehouse(
  id: string,
  input: UpdateWarehouseInput,
): Promise<Warehouse> {
  return apiRequest<Warehouse>(`/inventory/warehouses/${id}`, {
    method: "PATCH",
    json: input,
  });
}

export function listBalances(
  filters: ListBalancesFilters = {},
  signal?: AbortSignal,
): Promise<StockBalance[]> {
  return apiRequest<StockBalance[]>(
    `/inventory/balances${toQueryString({
      warehouseId: filters.warehouseId,
      variantId: filters.variantId,
    })}`,
    { signal },
  );
}

export function setMinStock(input: SetMinStockInput): Promise<StockBalance> {
  return apiRequest<StockBalance>("/inventory/balances/min-stock", {
    method: "PATCH",
    json: input,
  });
}

export function listStockAlerts(
  filters: ListAlertsFilters = {},
  signal?: AbortSignal,
): Promise<StockAlert[]> {
  return apiRequest<StockAlert[]>(
    `/inventory/alerts${toQueryString({
      warehouseId: filters.warehouseId,
    })}`,
    { signal },
  );
}

export function getInventoryValuation(
  filters: ListValuationFilters = {},
  signal?: AbortSignal,
): Promise<StockValuationReport> {
  return apiRequest<StockValuationReport>(
    `/inventory/valuation${toQueryString({
      warehouseId: filters.warehouseId,
    })}`,
    { signal },
  );
}

export function listMovements(
  filters: ListMovementsFilters = {},
  signal?: AbortSignal,
): Promise<StockMovement[]> {
  return apiRequest<StockMovement[]>(
    `/inventory/movements${toQueryString({
      warehouseId: filters.warehouseId,
      variantId: filters.variantId,
      limit: filters.limit,
    })}`,
    { signal },
  );
}

export function registerAdjustment(
  input: CreateAdjustmentInput,
): Promise<StockMovement> {
  return apiRequest<StockMovement>("/inventory/adjustments", {
    method: "POST",
    json: input,
  });
}

export function listTransfers(
  filters: ListTransfersFilters = {},
  signal?: AbortSignal,
): Promise<StockTransfer[]> {
  return apiRequest<StockTransfer[]>(
    `/inventory/transfers${toQueryString({
      warehouseId: filters.warehouseId,
      status: filters.status,
      limit: filters.limit,
    })}`,
    { signal },
  );
}

export function getTransfer(
  id: string,
  signal?: AbortSignal,
): Promise<StockTransfer> {
  return apiRequest<StockTransfer>(`/inventory/transfers/${id}`, { signal });
}

export function createTransfer(
  input: CreateTransferInput,
): Promise<StockTransfer> {
  return apiRequest<StockTransfer>("/inventory/transfers", {
    method: "POST",
    json: input,
  });
}

export function receiveTransfer(id: string): Promise<StockTransfer> {
  return apiRequest<StockTransfer>(`/inventory/transfers/${id}/receive`, {
    method: "POST",
  });
}

export function cancelTransfer(
  id: string,
  input: CancelTransferInput,
): Promise<StockTransfer> {
  return apiRequest<StockTransfer>(`/inventory/transfers/${id}/cancel`, {
    method: "POST",
    json: input,
  });
}

export function listCounts(
  filters: ListCountsFilters = {},
  signal?: AbortSignal,
): Promise<StockCount[]> {
  return apiRequest<StockCount[]>(
    `/inventory/counts${toQueryString({
      warehouseId: filters.warehouseId,
      status: filters.status,
      type: filters.type,
      limit: filters.limit,
    })}`,
    { signal },
  );
}

export function getCount(
  id: string,
  signal?: AbortSignal,
): Promise<StockCount> {
  return apiRequest<StockCount>(`/inventory/counts/${id}`, { signal });
}

export function createCount(input: CreateCountInput): Promise<StockCount> {
  return apiRequest<StockCount>("/inventory/counts", {
    method: "POST",
    json: input,
  });
}

export function upsertCountLines(
  id: string,
  input: UpsertCountLinesInput,
): Promise<StockCount> {
  return apiRequest<StockCount>(`/inventory/counts/${id}/lines`, {
    method: "PUT",
    json: input,
  });
}

export function closeCount(id: string): Promise<StockCount> {
  return apiRequest<StockCount>(`/inventory/counts/${id}/close`, {
    method: "POST",
  });
}

export function cancelCount(
  id: string,
  input: CancelCountInput,
): Promise<StockCount> {
  return apiRequest<StockCount>(`/inventory/counts/${id}/cancel`, {
    method: "POST",
    json: input,
  });
}

export function listLots(
  filters: ListLotsFilters = {},
  signal?: AbortSignal,
): Promise<StockLot[]> {
  return apiRequest<StockLot[]>(
    `/inventory/lots${toQueryString({
      warehouseId: filters.warehouseId,
      variantId: filters.variantId,
      onlyAvailable: filters.onlyAvailable,
      expiringWithinDays: filters.expiringWithinDays,
    })}`,
    { signal },
  );
}

export function listSerials(
  filters: ListSerialsFilters = {},
  signal?: AbortSignal,
): Promise<StockSerial[]> {
  return apiRequest<StockSerial[]>(
    `/inventory/serials${toQueryString({
      warehouseId: filters.warehouseId,
      variantId: filters.variantId,
      status: filters.status,
      search: filters.search,
      limit: filters.limit,
    })}`,
    { signal },
  );
}

/* -------------------------------------------------------------------------- */
/* Enriquecimiento con catálogo                                               */
/* -------------------------------------------------------------------------- */

const PRODUCT_PAGE_SIZE = 100;
const DETAIL_BATCH_SIZE = 6;

/**
 * Carga todas las variantes de productos del catálogo para poder mostrar SKU y
 * nombre junto a cada `variantId` y seleccionar variantes sin escribir UUID.
 */
export async function loadVariantCatalog(
  signal?: AbortSignal,
): Promise<VariantCatalogEntry[]> {
  const summaries = [];
  let page = 1;
  let total = Infinity;

  while (summaries.length < total) {
    const response = await listProducts(
      { page, pageSize: PRODUCT_PAGE_SIZE },
      signal,
    );
    summaries.push(...response.items);
    total = response.total;

    if (response.items.length < PRODUCT_PAGE_SIZE) {
      break;
    }
    page += 1;
  }

  const entries: VariantCatalogEntry[] = [];

  for (let i = 0; i < summaries.length; i += DETAIL_BATCH_SIZE) {
    const batch = summaries.slice(i, i + DETAIL_BATCH_SIZE);
    const details = await Promise.all(
      batch.map((product) => getProduct(product.id, signal)),
    );

    for (const product of details) {
      for (const variant of product.variants) {
        entries.push({
          variantId: variant.id,
          variantSku: variant.sku,
          variantName: variant.name,
          productId: product.id,
          productSku: product.sku,
          productName: product.name,
          unit: product.unit,
          cost: variant.cost,
          active: variant.active,
          trackLots: product.trackLots,
          trackSerials: product.trackSerials,
        });
      }
    }
  }

  entries.sort((a, b) => {
    const byProduct = a.productName.localeCompare(b.productName, "es");
    if (byProduct !== 0) {
      return byProduct;
    }
    return a.variantName.localeCompare(b.variantName, "es");
  });

  return entries;
}
