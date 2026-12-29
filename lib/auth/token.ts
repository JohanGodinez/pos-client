/**
 * Almacenamiento en cliente del access token JWT emitido por `pos-api`.
 *
 * Mantiene una caché en memoria para evitar lecturas repetidas a
 * `localStorage` y comprueba `window` para ser seguro durante el prerender de
 * Next.js (`cacheComponents: true`).
 */

export const ACCESS_TOKEN_STORAGE_KEY = "tpv_access_token";

let memoryToken: string | null | undefined = undefined;

function readFromStorage(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const value = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    return value && value.trim() !== "" ? value : null;
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (memoryToken === undefined) {
    memoryToken = readFromStorage();
  }

  return memoryToken;
}

export function setAccessToken(token: string): void {
  memoryToken = token;

  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
  } catch {
    // En entornos con almacenamiento restringido la sesión sigue activa en memoria.
  }
}

export function clearAccessToken(): void {
  memoryToken = null;

  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    // Sin acceso a `localStorage` basta con limpiar la caché en memoria.
  }
}

/** Invalida la caché local tras un evento `storage` originado en otra pestaña. */
export function syncAccessTokenFromStorage(): string | null {
  memoryToken = readFromStorage();
  return memoryToken;
}
