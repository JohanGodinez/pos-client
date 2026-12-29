import { apiRequest, toQueryString } from "./client";

export interface PriceListItem {
  id: string;
  priceListId: string;
  variantId: string;
  price: string;
  updatedAt: string;
}

export interface PriceList {
  id: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  itemsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PriceListDetail extends PriceList {
  items: PriceListItem[];
}

export interface CreatePriceListInput {
  code: string;
  name: string;
  description?: string | null;
  active?: boolean;
}

export interface UpdatePriceListInput {
  code?: string;
  name?: string;
  description?: string | null;
  active?: boolean;
}

export function listPriceLists(
  filters: { active?: boolean } = {},
  signal?: AbortSignal,
): Promise<PriceList[]> {
  return apiRequest<PriceList[]>(
    `/catalog/price-lists${toQueryString({ active: filters.active })}`,
    { signal },
  );
}

export function getPriceList(
  id: string,
  signal?: AbortSignal,
): Promise<PriceListDetail> {
  return apiRequest<PriceListDetail>(`/catalog/price-lists/${id}`, { signal });
}

export function createPriceList(
  input: CreatePriceListInput,
): Promise<PriceList> {
  return apiRequest<PriceList>("/catalog/price-lists", {
    method: "POST",
    json: input,
  });
}

export function updatePriceList(
  id: string,
  input: UpdatePriceListInput,
): Promise<PriceList> {
  return apiRequest<PriceList>(`/catalog/price-lists/${id}`, {
    method: "PATCH",
    json: input,
  });
}

export function replacePriceListItems(
  id: string,
  items: Array<{ variantId: string; price: string }>,
): Promise<PriceListDetail> {
  return apiRequest<PriceListDetail>(`/catalog/price-lists/${id}/items`, {
    method: "PUT",
    json: { items },
  });
}

export function deletePriceList(id: string): Promise<void> {
  return apiRequest<void>(`/catalog/price-lists/${id}`, {
    method: "DELETE",
  });
}
