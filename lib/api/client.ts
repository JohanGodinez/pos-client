/**
 * Cliente HTTP mínimo para `pos-api` (sin librerías de fetching).
 *
 * Todas las respuestas son JSON y los importes llegan como cadenas decimales:
 * este módulo no las convierte nunca a `number`.
 */

import { getAccessToken } from "@/lib/auth/token";
import { getActiveTenantSlug, TENANT_SLUG_HEADER } from "@/lib/tenant";

const DEFAULT_API_URL = "http://localhost:3001";

/** Base URL de la API: `NEXT_PUBLIC_API_URL` o el puerto por defecto de `pos-api`. */
export const apiBaseUrl: string =
  process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_URL;

type UnauthorizedListener = () => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();

/**
 * Registra un manejador que se ejecuta cuando una petición autenticada recibe
 * `401` con el token actualmente vigente. Devuelve una función para cancelar la
 * suscripción.
 */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  for (const listener of Array.from(unauthorizedListeners)) {
    listener();
  }
}

/** Error de la API con el código de estado y un mensaje legible para la interfaz. */
export class ApiError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
  }
}

export type ApiQueryValue = string | number | boolean | null | undefined;

/** Mensaje legible de cualquier error lanzado por `apiRequest`. */
export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message !== "") {
    return error.message;
  }
  return "Se produjo un error inesperado.";
}

/**
 * `true` cuando la petición se canceló con `AbortController`.
 *
 * La comprobación es estructural (`name === "AbortError"`) y no por
 * `instanceof Error`: el error puede venir de otro realm (iframe, worker o
 * `DOMException` de una implementación distinta).
 */
export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

/**
 * Query string a partir de un objeto plano. Descarta `null`, `undefined` y las
 * cadenas vacías para no enviar parámetros sin valor.
 */
export function toQueryString(params: Record<string, ApiQueryValue>): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") {
      continue;
    }
    search.set(key, String(value));
  }

  const query = search.toString();
  return query === "" ? "" : `?${query}`;
}

export interface ApiRequestInit extends Omit<RequestInit, "body"> {
  /** Cuerpo de la petición; se serializa a JSON y añade `Content-Type`. */
  json?: unknown;
  /**
   * Adjunta `Authorization: Bearer <token>` cuando hay sesión y notifica un
   * `401` al manejador de sesión. Activo por defecto; se desactiva en login.
   */
  auth?: boolean;
  /**
   * Evita disparar el manejador global de `401` (por ejemplo, al hidratar la
   * sesión con `GET /auth/me`, que ya gestiona su propia transición).
   */
  skipUnauthorizedHandler?: boolean;
  /**
   * Sobrescribe el `X-Tenant-Slug` enviado en la petición.
   * - `undefined`: usa el slug activo (`getActiveTenantSlug()`).
   * - `null`: omite la cabecera (útil en `POST /auth/login` para auto-descubrimiento).
   */
  tenantSlug?: string | null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Mensaje legible de un error de NestJS (`{ statusCode, message, error }`).
 * `message` puede llegar como array de cadenas: se unen en una sola frase.
 */
function readErrorMessage(body: unknown, status: number): string {
  if (typeof body === "object" && body !== null) {
    const { message } = body as { message?: unknown };

    if (Array.isArray(message)) {
      const joined = message
        .filter((item): item is string => typeof item === "string")
        .join(" ");
      if (joined !== "") {
        return joined;
      }
    } else if (typeof message === "string" && message !== "") {
      return message;
    }
  }

  return `No se pudo completar la petición (${status}).`;
}

/**
 * Petición JSON a `pos-api`.
 *
 * - Devuelve `undefined` cuando la respuesta es 204 o llega sin cuerpo.
 * - Lanza `ApiError` con el mensaje del servidor cuando la respuesta no es 2xx.
 * - Lanza `ApiError` con `statusCode` 0 cuando no hay conexión; las
 *   cancelaciones con `AbortController` se propagan tal cual.
 */
export async function apiRequest<T>(
  path: string,
  init: ApiRequestInit = {},
): Promise<T> {
  const {
    json,
    headers,
    auth = true,
    skipUnauthorizedHandler = false,
    tenantSlug: tenantSlugOverride,
    ...rest
  } = init;

  const token = auth ? getAccessToken() : null;
  const tenantSlug =
    tenantSlugOverride === undefined
      ? getActiveTenantSlug()
      : tenantSlugOverride;
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");
  if (tenantSlug !== null && !requestHeaders.has(TENANT_SLUG_HEADER)) {
    requestHeaders.set(TENANT_SLUG_HEADER, tenantSlug);
  }
  if (json !== undefined) {
    requestHeaders.set("Content-Type", "application/json");
  }
  if (auth && token !== null && !requestHeaders.has("Authorization")) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...rest,
      headers: requestHeaders,
      body: json === undefined ? undefined : JSON.stringify(json),
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    throw new ApiError("No se pudo conectar con el servidor.", 0);
  }

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  const text = await response.text();
  const body: unknown = text === "" ? undefined : parseJson(text);

  if (!response.ok) {
    if (
      response.status === 401 &&
      auth &&
      !skipUnauthorizedHandler &&
      getAccessToken() === token
    ) {
      notifyUnauthorized();
    }
    throw new ApiError(readErrorMessage(body, response.status), response.status);
  }

  return body as T;
}
