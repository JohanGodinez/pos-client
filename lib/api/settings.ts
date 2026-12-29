import { apiRequest } from "./client";

export interface BusinessSettings {
  businessName: string;
  taxId: string | null;
  phone: string | null;
  address: string | null;
  currencyCode: string;
  currencySymbol: string;
  timeZone: string;
  receiptFooter: string;
  updatedAt: string;
}

export interface UpdateBusinessSettingsInput {
  businessName?: string;
  taxId?: string | null;
  phone?: string | null;
  address?: string | null;
  currencyCode?: string;
  currencySymbol?: string;
  timeZone?: string;
  receiptFooter?: string;
}

export function getBusinessSettings(
  signal?: AbortSignal,
): Promise<BusinessSettings> {
  return apiRequest<BusinessSettings>("/settings/business", {
    signal,
    auth: false,
  });
}

export function updateBusinessSettings(
  input: UpdateBusinessSettingsInput,
): Promise<BusinessSettings> {
  return apiRequest<BusinessSettings>("/settings/business", {
    method: "PATCH",
    json: input,
  });
}
