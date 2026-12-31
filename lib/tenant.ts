/**
 * Resolución del identificador de empresa (tenant slug) en el cliente.
 *
 * - En producción con `NEXT_PUBLIC_BASE_DOMAIN` (ej. `mitpv.com`), el slug se
 *   extrae automáticamente del subdominio (`abarrotes.mitpv.com` -> `abarrotes`).
 * - En desarrollo local (`localhost` / `127.0.0.1`) o sin subdominio, se lee y
 *   guarda en `localStorage` (`tpv_tenant_slug`) desde la pantalla de login.
 */

export const TENANT_SLUG_STORAGE_KEY = "tpv_tenant_slug";
export const TENANT_SLUG_HEADER = "X-Tenant-Slug";

const TENANT_SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;
const RESERVED_SUBDOMAINS = new Set([
  "www",
  "api",
  "admin",
  "platform",
  "master",
  "app",
]);

const BASE_DOMAIN =
  process.env.NEXT_PUBLIC_BASE_DOMAIN?.trim().toLowerCase().replace(/^\.+|\.+$/g, "") ??
  "";

const DEFAULT_TENANT_SLUG =
  process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG?.trim().toLowerCase() ?? "";

export function normalizeTenantSlug(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  return normalized === "" ? null : normalized;
}

export function isValidTenantSlug(slug: string): boolean {
  return TENANT_SLUG_REGEX.test(slug) && !RESERVED_SUBDOMAINS.has(slug);
}

/** Extrae el slug de subdominio si `hostname` pertenece a `baseDomain`. */
export function extractSubdomainSlug(
  hostname: string,
  baseDomain: string = BASE_DOMAIN,
): string | null {
  const cleanBase = baseDomain.trim().toLowerCase().replace(/^\.+|\.+$/g, "");
  if (cleanBase === "") {
    return null;
  }

  const cleanHost = hostname.trim().toLowerCase();
  const suffix = `.${cleanBase}`;
  if (!cleanHost.endsWith(suffix)) {
    return null;
  }

  const subdomain = cleanHost.slice(0, -suffix.length);
  if (
    subdomain === "" ||
    subdomain.includes(".") ||
    RESERVED_SUBDOMAINS.has(subdomain)
  ) {
    return null;
  }

  return subdomain;
}

/** Devuelve el slug fijado por subdominio en el navegador, o `null` si no aplica. */
export function getSubdomainTenantSlug(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return extractSubdomainSlug(window.location.hostname);
}

/** Lee el slug guardado manualmente en `localStorage` (entorno local). */
export function getStoredTenantSlug(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return normalizeTenantSlug(
      window.localStorage.getItem(TENANT_SLUG_STORAGE_KEY),
    );
  } catch {
    return null;
  }
}

/** Guarda el slug de empresa en `localStorage` (usado en `/login` sin subdominio). */
export function setStoredTenantSlug(slug: string): void {
  if (typeof window === "undefined") {
    return;
  }
  const normalized = normalizeTenantSlug(slug);
  try {
    if (normalized) {
      window.localStorage.setItem(TENANT_SLUG_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(TENANT_SLUG_STORAGE_KEY);
    }
  } catch {
    // En entornos con almacenamiento restringido se ignora.
  }
}

/**
 * Devuelve el slug de empresa activo para las peticiones HTTP, la sesión JWT y
 * la base IndexedDB offline.
 */
export function getActiveTenantSlug(): string | null {
  return (
    getSubdomainTenantSlug() ??
    getStoredTenantSlug() ??
    normalizeTenantSlug(DEFAULT_TENANT_SLUG)
  );
}
