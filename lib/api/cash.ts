/**
 * Endpoints de caja de `pos-api` (`/cash-sessions`).
 *
 * Todos los importes (`openingAmount`, `closingAmount`, `cashInTotal`,
 * `cashOutTotal`, `expectedAmount`, `difference`, `amount`) viajan y llegan
 * siempre como cadenas decimales: aquí nunca se convierten a `number`.
 */
import { ApiError, apiRequest, toQueryString } from "./client";

/* -------------------------------------------------------------------------- */
/* Tipos                                                                      */
/* -------------------------------------------------------------------------- */

export type CashSessionStatus = "open" | "closed";
export type CashMovementType = "in" | "out";

export interface CashMovementDto {
  id: string;
  cashSessionId: string;
  type: CashMovementType;
  amount: string;
  reason: string;
  saleId: string | null;
  createdAt: string;
}

export interface CashSessionSummary {
  id: string;
  warehouseId: string;
  status: CashSessionStatus;
  openingAmount: string;
  closingAmount: string | null;
  cashInTotal: string;
  cashOutTotal: string;
  expectedAmount: string;
  /** Diferencia de arqueo (`closingAmount - expectedAmount`); `null` si el turno sigue abierto. */
  difference: string | null;
  notes: string | null;
  openedAt: string;
  closedAt: string | null;
}

export interface CashSessionDetail extends CashSessionSummary {
  movements: CashMovementDto[];
}

export interface OpenCashSessionInput {
  warehouseId: string;
  openingAmount?: string;
  notes?: string;
}

export interface CurrentCashSessionFilters {
  warehouseId?: string;
}

export interface ListCashSessionsFilters {
  warehouseId?: string;
  status?: CashSessionStatus;
  limit?: number;
}

export interface CreateCashMovementInput {
  type: CashMovementType;
  amount: string;
  reason: string;
}

export interface CloseCashSessionInput {
  closingAmount: string;
  notes?: string;
}

/* -------------------------------------------------------------------------- */
/* Peticiones HTTP                                                            */
/* -------------------------------------------------------------------------- */

export function openCashSession(
  input: OpenCashSessionInput,
): Promise<CashSessionDetail> {
  return apiRequest<CashSessionDetail>("/cash-sessions/open", {
    method: "POST",
    json: input,
  });
}

/**
 * Consulta el turno abierto actual. Devuelve `null` cuando la API responde
 * `404` (no hay ningún turno abierto para el almacén seleccionado).
 */
export async function getCurrentCashSession(
  filters: CurrentCashSessionFilters = {},
  signal?: AbortSignal,
): Promise<CashSessionDetail | null> {
  try {
    return await apiRequest<CashSessionDetail>(
      `/cash-sessions/current${toQueryString({
        warehouseId: filters.warehouseId,
      })}`,
      { signal },
    );
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) {
      return null;
    }
    throw error;
  }
}

export function listCashSessions(
  filters: ListCashSessionsFilters = {},
  signal?: AbortSignal,
): Promise<CashSessionSummary[]> {
  return apiRequest<CashSessionSummary[]>(
    `/cash-sessions${toQueryString({
      warehouseId: filters.warehouseId,
      status: filters.status,
      limit: filters.limit,
    })}`,
    { signal },
  );
}

export function getCashSession(
  id: string,
  signal?: AbortSignal,
): Promise<CashSessionDetail> {
  return apiRequest<CashSessionDetail>(`/cash-sessions/${id}`, { signal });
}

export function addCashMovement(
  sessionId: string,
  input: CreateCashMovementInput,
): Promise<CashMovementDto> {
  return apiRequest<CashMovementDto>(
    `/cash-sessions/${sessionId}/movements`,
    {
      method: "POST",
      json: input,
    },
  );
}

export function closeCashSession(
  sessionId: string,
  input: CloseCashSessionInput,
): Promise<CashSessionDetail> {
  return apiRequest<CashSessionDetail>(`/cash-sessions/${sessionId}/close`, {
    method: "POST",
    json: input,
  });
}
