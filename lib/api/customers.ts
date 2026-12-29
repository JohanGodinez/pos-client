/**
 * Endpoints de clientes de `pos-api` (`GET/POST/PATCH /customers` y
 * `GET /customers/:id/sales`).
 *
 * Los importes (`creditLimit`, `creditBalance`, `availableCredit`, `totalSpent`)
 * viajan y llegan siempre como cadenas decimales.
 */
import { apiRequest, toQueryString } from "./client";
import type { SaleStatus } from "./sales";

export interface Customer {
  id: string;
  code: string;
  name: string;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  priceListId: string | null;
  creditLimit: string;
  creditBalance: string;
  availableCredit: string;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ListCustomersFilters {
  search?: string;
  active?: boolean;
  limit?: number;
}

export interface CreateCustomerInput {
  code: string;
  name: string;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  priceListId?: string | null;
  creditLimit?: string;
  notes?: string | null;
  active?: boolean;
}

export interface UpdateCustomerInput {
  code?: string;
  name?: string;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  priceListId?: string | null;
  creditLimit?: string;
  notes?: string | null;
  active?: boolean;
}

export interface CustomerSaleItem {
  id: string;
  clientUuid: string;
  warehouseId: string;
  status: SaleStatus;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  total: string;
  notes: string | null;
  createdAt: string;
}

export interface CustomerSalesHistory {
  customer: Customer;
  totalSales: number;
  totalSpent: string;
  sales: CustomerSaleItem[];
}

export type CustomerCreditMovementType = "charge" | "payment" | "void_refund";

export interface CustomerCreditMovement {
  id: string;
  customerId: string;
  type: CustomerCreditMovementType;
  amount: string;
  balanceAfter: string;
  paymentMethod: "cash" | "card" | "transfer" | null;
  saleId: string | null;
  cashSessionId: string | null;
  reference: string | null;
  reason: string;
  createdAt: string;
}

export interface CustomerCreditLedger {
  customer: Customer;
  movements: CustomerCreditMovement[];
}

export interface RegisterCustomerPaymentInput {
  amount: string;
  method: "cash" | "card" | "transfer";
  cashSessionId?: string;
  reference?: string;
  notes?: string;
}

export interface RegisterCustomerPaymentResult {
  customer: Customer;
  movement: CustomerCreditMovement;
}

export function listCustomers(
  filters: ListCustomersFilters = {},
  signal?: AbortSignal,
): Promise<Customer[]> {
  return apiRequest<Customer[]>(
    `/customers${toQueryString({
      search: filters.search,
      active: filters.active,
      limit: filters.limit,
    })}`,
    { signal },
  );
}

export function getCustomer(
  id: string,
  signal?: AbortSignal,
): Promise<Customer> {
  return apiRequest<Customer>(`/customers/${id}`, { signal });
}

export function getCustomerSales(
  id: string,
  limit = 50,
  signal?: AbortSignal,
): Promise<CustomerSalesHistory> {
  return apiRequest<CustomerSalesHistory>(
    `/customers/${id}/sales${toQueryString({ limit })}`,
    { signal },
  );
}

export function createCustomer(input: CreateCustomerInput): Promise<Customer> {
  return apiRequest<Customer>("/customers", {
    method: "POST",
    json: input,
  });
}

export function updateCustomer(
  id: string,
  input: UpdateCustomerInput,
): Promise<Customer> {
  return apiRequest<Customer>(`/customers/${id}`, {
    method: "PATCH",
    json: input,
  });
}

export function getCustomerCreditMovements(
  id: string,
  limit = 50,
  signal?: AbortSignal,
): Promise<CustomerCreditLedger> {
  return apiRequest<CustomerCreditLedger>(
    `/customers/${id}/credit-movements${toQueryString({ limit })}`,
    { signal },
  );
}

export function registerCustomerPayment(
  id: string,
  input: RegisterCustomerPaymentInput,
): Promise<RegisterCustomerPaymentResult> {
  return apiRequest<RegisterCustomerPaymentResult>(
    `/customers/${id}/payments`,
    {
      method: "POST",
      json: input,
    },
  );
}
