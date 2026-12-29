/**
 * Endpoints de reportes y auditoría de `pos-api` (`/reports/*`).
 * Todos los importes y cantidades llegan como cadenas decimales.
 */
import { apiRequest, toQueryString } from "./client";
import type { PaymentMethod } from "./sales";

export interface SalesByMethodItem {
  method: PaymentMethod;
  amount: string;
  count: number;
}

export interface SalesByDayItem {
  date: string;
  saleCount: number;
  total: string;
}

export interface SalesSummaryReport {
  from: string | null;
  to: string | null;
  warehouseId: string | null;
  saleCount: number;
  voidedCount: number;
  pendingReviewCount: number;
  grossSales: string;
  discountTotal: string;
  taxTotal: string;
  netSales: string;
  returnsTotal: string;
  averageTicket: string;
  byPaymentMethod: SalesByMethodItem[];
  byDay: SalesByDayItem[];
}

export interface TopProductMarginItem {
  variantId: string;
  variantSku: string;
  variantName: string;
  productName: string;
  quantitySold: string;
  revenue: string;
  estimatedCost: string;
  grossMargin: string;
  marginPercent: string;
}

export interface NoRotationItem {
  variantId: string;
  variantSku: string;
  variantName: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  quantity: string;
  averageCost: string;
  totalValue: string;
  lastSaleAt: string | null;
}

export interface ReconciliationDiscrepancy {
  variantId: string;
  warehouseId: string;
  balanceQuantity: string;
  kardexSum: string;
  difference: string;
}

export interface InventoryReconciliationReport {
  warehouseId: string | null;
  checkedCount: number;
  discrepanciesCount: number;
  discrepancies: ReconciliationDiscrepancy[];
}

export interface AuditLogItem {
  id: string;
  userId: string | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export function getSalesSummaryReport(
  filters: { from?: string; to?: string; warehouseId?: string } = {},
  signal?: AbortSignal,
): Promise<SalesSummaryReport> {
  return apiRequest<SalesSummaryReport>(
    `/reports/sales-summary${toQueryString(filters)}`,
    { signal },
  );
}

export function getTopProductsReport(
  filters: {
    from?: string;
    to?: string;
    warehouseId?: string;
    limit?: number;
  } = {},
  signal?: AbortSignal,
): Promise<TopProductMarginItem[]> {
  return apiRequest<TopProductMarginItem[]>(
    `/reports/top-products${toQueryString(filters)}`,
    { signal },
  );
}

export function getNoRotationReport(
  filters: { days?: number; warehouseId?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<NoRotationItem[]> {
  return apiRequest<NoRotationItem[]>(
    `/reports/no-rotation${toQueryString(filters)}`,
    { signal },
  );
}

export function getInventoryReconciliation(
  filters: { warehouseId?: string } = {},
  signal?: AbortSignal,
): Promise<InventoryReconciliationReport> {
  return apiRequest<InventoryReconciliationReport>(
    `/reports/inventory-reconciliation${toQueryString(filters)}`,
    { signal },
  );
}

export function listAuditLogs(
  filters: { action?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<AuditLogItem[]> {
  return apiRequest<AuditLogItem[]>(
    `/reports/audit-logs${toQueryString(filters)}`,
    { signal },
  );
}
