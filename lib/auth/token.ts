/**
 * Almacenamiento en cliente del access token JWT emitido por `pos-api`.
 *
 * Aísla la clave por empresa (`tpv_access_token:<slug>`) cuando hay tenant
 * activo para evitar mezclar sesiones al cambiar de empresa en entorno local.
 */

import { getActiveTenantSlug } from "@/lib/tenant";

export const ACCESS_TOKEN_STORAGE_PREFIX = "tpv_access_token";

let memoryKey: string | null = null;
let memoryToken: string | null | undefined = undefined;

export function getAccessTokenStorageKey(): string {
  const slug = getActiveTenantSlug();
  return slug ? `${ACCESS_TOKEN_STORAGE_PREFIX}:${slug}` : ACCESS_TOKEN_STORAGE_PREFIX;
}

function readFromStorage(key: string): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const value = window.localStorage.getItem(key);
    return value && value.trim() !== "" ? value : null;
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  const key = getAccessTokenStorageKey();
  if (memoryToken === undefined || memoryKey !== key) {
    memoryKey = key;
    memoryToken = readFromStorage(key);
  }

  return memoryToken;
}

export function setAccessToken(token: string): void {
  const key = getAccessTokenStorageKey();
  memoryKey = key;
  memoryToken = token;

  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(key, token);
  } catch {
    // En entornos con almacenamiento restringido la sesión sigue activa en memoria.
  }
}

export function clearAccessToken(): void {
  const key = getAccessTokenStorageKey();
  memoryKey = key;
  memoryToken = null;

  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(key);
  } catch {
    // Sin acceso a `localStorage` basta con limpiar la caché en memoria.
  }
}

/** Invalida la caché local tras un evento `storage` originado en otra pestaña. */
export function syncAccessTokenFromStorage(): string | null {
  const key = getAccessTokenStorageKey();
  memoryKey = key;
  memoryToken = readFromStorage(key);
  return memoryToken;
}
