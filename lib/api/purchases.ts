/**
 * Endpoints de compras de `pos-api`: proveedores (`/purchases/suppliers`) y
 * órdenes de compra con recepción a inventario (`/purchases/orders`).
 *
 * Cantidades (`numeric(12, 3)`) e importes (`numeric(12, 2)`) viajan y llegan
 * siempre como cadenas decimales.
 */
import { apiRequest, toQueryString } from "./client";

export type PurchaseOrderStatus =
  | "ordered"
  | "partial"
  | "received"
  | "cancelled";

export interface Supplier {
  id: string;
  code: string;
  name: string;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ListSuppliersFilters {
  search?: string;
  active?: boolean;
  limit?: number;
}

export interface CreateSupplierInput {
  code: string;
  name: string;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
  active?: boolean;
}

export interface UpdateSupplierInput {
  code?: string;
  name?: string;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
  active?: boolean;
}

export interface PurchaseOrderLine {
  id: string;
  variantId: string;
  orderedQuantity: string;
  receivedQuantity: string;
  pendingQuantity: string;
  unitCost: string;
  taxRate: string;
  lineTotal: string;
}

export interface PurchaseOrder {
  id: string;
  supplierId: string;
  warehouseId: string;
  status: PurchaseOrderStatus;
  subtotal: string;
  taxTotal: string;
  total: string;
  notes: string | null;
  cancelReason: string | null;
  orderedAt: string;
  receivedAt: string | null;
  cancelledAt: string | null;
  updatedAt: string;
  lines: PurchaseOrderLine[];
}

export interface ListPurchaseOrdersFilters {
  supplierId?: string;
  warehouseId?: string;
  status?: PurchaseOrderStatus;
  limit?: number;
}

export interface CreatePurchaseOrderLineInput {
  variantId: string;
  quantity: string;
  unitCost: string;
  taxRate?: string;
}

export interface CreatePurchaseOrderInput {
  supplierId: string;
  warehouseId: string;
  notes?: string;
  lines: CreatePurchaseOrderLineInput[];
}

export interface ReceivePurchaseOrderLineInput {
  variantId: string;
  quantity: string;
  unitCost?: string;
  lotNumber?: string;
  expiresAt?: string;
  serialNumbers?: string[];
}

export interface ReceivePurchaseOrderInput {
  lines: ReceivePurchaseOrderLineInput[];
  notes?: string;
}

export function listSuppliers(
  filters: ListSuppliersFilters = {},
  signal?: AbortSignal,
): Promise<Supplier[]> {
  return apiRequest<Supplier[]>(
    `/purchases/suppliers${toQueryString({
      search: filters.search,
      active: filters.active,
      limit: filters.limit,
    })}`,
    { signal },
  );
}

export function createSupplier(input: CreateSupplierInput): Promise<Supplier> {
  return apiRequest<Supplier>("/purchases/suppliers", {
    method: "POST",
    json: input,
  });
}

export function updateSupplier(
  id: string,
  input: UpdateSupplierInput,
): Promise<Supplier> {
  return apiRequest<Supplier>(`/purchases/suppliers/${id}`, {
    method: "PATCH",
    json: input,
  });
}

export function listPurchaseOrders(
  filters: ListPurchaseOrdersFilters = {},
  signal?: AbortSignal,
): Promise<PurchaseOrder[]> {
  return apiRequest<PurchaseOrder[]>(
    `/purchases/orders${toQueryString({
      supplierId: filters.supplierId,
      warehouseId: filters.warehouseId,
      status: filters.status,
      limit: filters.limit,
    })}`,
    { signal },
  );
}

export function createPurchaseOrder(
  input: CreatePurchaseOrderInput,
): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>("/purchases/orders", {
    method: "POST",
    json: input,
  });
}

export function receivePurchaseOrder(
  id: string,
  input: ReceivePurchaseOrderInput,
): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(`/purchases/orders/${id}/receive`, {
    method: "POST",
    json: input,
  });
}

export function cancelPurchaseOrder(
  id: string,
  reason: string,
): Promise<PurchaseOrder> {
  return apiRequest<PurchaseOrder>(`/purchases/orders/${id}/cancel`, {
    method: "POST",
    json: { reason },
  });
}
