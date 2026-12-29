/**
 * Endpoints de ventas de `pos-api` (`GET /sales`, `GET /sales/:id`,
 * `GET /sales/discount-policy`, `POST /sales`, `POST /sales/:id/void`) y
 * cargador del catálogo vendible con precios, impuestos y códigos de barras.
 *
 * Cantidades (`numeric(12, 3)`) e importes (`numeric(12, 2)`) viajan y llegan
 * siempre como cadenas decimales: aquí nunca se convierten a `number`.
 */
import type { UserRole } from "./auth";
import { getProduct, listProducts } from "./catalog";
import { apiRequest, toQueryString } from "./client";

/* -------------------------------------------------------------------------- */
/* Tipos de venta                                                             */
/* -------------------------------------------------------------------------- */

export type SaleStatus = "completed" | "pending_review" | "voided";
export type PaymentMethod = "cash" | "card" | "transfer" | "credit";

/**
 * Respaldo local de límites de descuento por rol (como cadena decimal) en caso
 * de que `GET /sales/discount-policy` aún esté cargando o falle.
 */
export const DEFAULT_DISCOUNT_LIMIT_PERCENT_BY_ROLE: Readonly<
  Partial<Record<UserRole, string>>
> = {
  cajero: "5.00",
  supervisor: "20.00",
  admin: "100.00",
};

export interface DiscountPolicyDto {
  maxDiscountPercent: string;
  limitsByRole: Readonly<Partial<Record<UserRole, string>>>;
}

export interface CreateSaleLineInput {
  variantId: string;
  quantity: string;
  unitPrice: string;
  discountAmount?: string;
  taxRate?: string;
}

export interface CreateSalePaymentInput {
  method: PaymentMethod;
  amount: string;
  /** Efectivo entregado, solo para calcular el cambio. */
  tendered?: string;
  reference?: string;
}

export interface CreateSaleInput {
  /** UUID generado en la caja: identifica la venta entre reintentos. */
  clientUuid: string;
  cashSessionId: string;
  customerId?: string;
  lines: CreateSaleLineInput[];
  payments: CreateSalePaymentInput[];
  /** Descuento global a nivel de ticket (cadena decimal >= 0). */
  discountAmount?: string;
  notes?: string;
  /** `true` cuando la venta se registró sin conexión y se sincroniza después. */
  offlineSynced?: boolean;
}

export interface SaleLineDto {
  id: string;
  variantId: string;
  quantity: string;
  unitPrice: string;
  discountAmount: string;
  taxRate: string;
  taxAmount: string;
  lineTotal: string;
}

export interface PaymentDto {
  id: string;
  method: PaymentMethod;
  amount: string;
  tendered: string | null;
  changeAmount: string | null;
  reference: string | null;
  createdAt: string;
}

export interface SaleDto {
  id: string;
  clientUuid: string;
  cashSessionId: string;
  warehouseId: string;
  customerId: string | null;
  status: SaleStatus;
  needsReview: boolean;
  subtotal: string;
  lineDiscountTotal: string;
  ticketDiscountAmount: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  notes: string | null;
  createdAt: string;
  lines: SaleLineDto[];
  payments: PaymentDto[];
}

export interface SalePaymentSummaryDto {
  method: PaymentMethod;
  amount: string;
}

/** Importes siempre como cadenas: el cliente solo los formatea. */
export interface SaleSummaryDto {
  id: string;
  clientUuid: string;
  cashSessionId: string;
  warehouseId: string;
  customerId: string | null;
  status: SaleStatus;
  needsReview: boolean;
  subtotal: string;
  lineDiscountTotal: string;
  ticketDiscountAmount: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  notes: string | null;
  createdAt: string;
  lineCount: number;
  paymentCount: number;
  payments: SalePaymentSummaryDto[];
}

export interface ListSalesFilters {
  status?: SaleStatus;
  warehouseId?: string;
  cashSessionId?: string;
  /** Fecha `YYYY-MM-DD` o fecha y hora ISO 8601 válida. */
  from?: string;
  /** Fecha `YYYY-MM-DD` o fecha y hora ISO 8601 válida. */
  to?: string;
  /** Cantidad máxima de registros (1 a 200; por defecto 50 en la API). */
  limit?: number;
}

export interface VoidSaleInput {
  reason: string;
}

export interface CreateSaleResult {
  sale: SaleDto;
  /** `true` cuando la venta ya existía y se devolvió sin duplicar nada. */
  replayed: boolean;
}

export interface SaleReturnLineDto {
  id: string;
  saleLineId: string;
  variantId: string;
  quantity: string;
  refundAmount: string;
}

export interface SaleReturnDto {
  id: string;
  saleId: string;
  warehouseId: string;
  cashSessionId: string | null;
  refundMethod: PaymentMethod;
  total: string;
  reason: string;
  createdAt: string;
  lines: SaleReturnLineDto[];
}

export interface CreateSaleReturnInput {
  refundMethod: PaymentMethod;
  reason: string;
  lines: Array<{ saleLineId: string; quantity: string }>;
}

/* -------------------------------------------------------------------------- */
/* Catálogo vendible para caja                                                */
/* -------------------------------------------------------------------------- */

export interface SellableVariantEntry {
  variantId: string;
  variantSku: string;
  variantName: string;
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  price: string;
  taxRate: string;
  barcodes: string[];
}

const PRODUCT_PAGE_SIZE = 100;
const DETAIL_BATCH_SIZE = 6;

/**
 * Carga las variantes activas de productos activos junto con su precio,
 * porcentaje de impuesto y códigos de barras asociados.
 */
export async function loadSellableCatalog(
  signal?: AbortSignal,
): Promise<SellableVariantEntry[]> {
  const summaries = [];
  let page = 1;
  let total = Infinity;

  while (summaries.length < total) {
    const response = await listProducts(
      { status: "active", page, pageSize: PRODUCT_PAGE_SIZE },
      signal,
    );
    summaries.push(...response.items);
    total = response.total;

    if (response.items.length < PRODUCT_PAGE_SIZE) {
      break;
    }
    page += 1;
  }

  const entries: SellableVariantEntry[] = [];

  for (let i = 0; i < summaries.length; i += DETAIL_BATCH_SIZE) {
    const batch = summaries.slice(i, i + DETAIL_BATCH_SIZE);
    const details = await Promise.all(
      batch.map((product) => getProduct(product.id, signal)),
    );

    for (const product of details) {
      const productLevelBarcodes = product.barcodes
        .filter((barcode) => barcode.variantId === null)
        .map((barcode) => barcode.code);

      for (const variant of product.variants) {
        if (!variant.active) {
          continue;
        }
        const variantBarcodes = product.barcodes
          .filter((barcode) => barcode.variantId === variant.id)
          .map((barcode) => barcode.code);
        const barcodes = Array.from(
          new Set([...variantBarcodes, ...productLevelBarcodes]),
        );

        entries.push({
          variantId: variant.id,
          variantSku: variant.sku,
          variantName: variant.name,
          productId: product.id,
          productSku: product.sku,
          productName: product.name,
          unit: product.unit,
          price: variant.price,
          taxRate: product.taxRate,
          barcodes,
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

/* -------------------------------------------------------------------------- */
/* Peticiones HTTP y utilidades de idempotencia                               */
/* -------------------------------------------------------------------------- */

/** Genera un UUID v4 en caja para garantizar la idempotencia del cobro. */
export function generateClientUuid(): string {
  return crypto.randomUUID();
}

export function listSales(
  filters: ListSalesFilters = {},
  signal?: AbortSignal,
): Promise<SaleSummaryDto[]> {
  return apiRequest<SaleSummaryDto[]>(
    `/sales${toQueryString({
      status: filters.status,
      warehouseId: filters.warehouseId,
      cashSessionId: filters.cashSessionId,
      from: filters.from,
      to: filters.to,
      limit: filters.limit,
    })}`,
    { signal },
  );
}

export function getDiscountPolicy(
  signal?: AbortSignal,
): Promise<DiscountPolicyDto> {
  return apiRequest<DiscountPolicyDto>("/sales/discount-policy", { signal });
}

export function getSale(id: string, signal?: AbortSignal): Promise<SaleDto> {
  return apiRequest<SaleDto>(`/sales/${encodeURIComponent(id)}`, { signal });
}

export function createSale(input: CreateSaleInput): Promise<CreateSaleResult> {
  return apiRequest<CreateSaleResult>("/sales", {
    method: "POST",
    json: input,
  });
}

export function voidSale(id: string, input: VoidSaleInput): Promise<SaleDto> {
  return apiRequest<SaleDto>(`/sales/${encodeURIComponent(id)}/void`, {
    method: "POST",
    json: input,
  });
}

export function listSaleReturns(
  saleId: string,
  signal?: AbortSignal,
): Promise<SaleReturnDto[]> {
  return apiRequest<SaleReturnDto[]>(
    `/sales/${encodeURIComponent(saleId)}/returns`,
    { signal },
  );
}

export function createSaleReturn(
  saleId: string,
  input: CreateSaleReturnInput,
): Promise<SaleReturnDto> {
  return apiRequest<SaleReturnDto>(
    `/sales/${encodeURIComponent(saleId)}/returns`,
    {
      method: "POST",
      json: input,
    },
  );
}
