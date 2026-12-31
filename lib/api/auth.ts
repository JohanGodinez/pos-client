/**
 * Contrato de autenticación de `pos-api`: `POST /auth/login` y `GET /auth/me`.
 */
import { apiRequest } from "./client";
import { getSubdomainTenantSlug } from "@/lib/tenant";

export type UserRole = "admin" | "supervisor" | "cajero" | "bodeguero";

export const PERMISSION_VALUES = [
  "catalog:read",
  "catalog:create",
  "catalog:update",
  "catalog:delete",
  "inventory:read",
  "inventory:create",
  "sales:read",
  "sales:create",
  "sales:void",
  "cash:read",
  "cash:create",
  "cash:update",
  "users:read",
  "users:create",
  "users:update",
] as const;

export type Permission = (typeof PERMISSION_VALUES)[number];

export interface AuthUser {
  id: string;
  email: string;
  roles: UserRole[];
  permissions: Permission[];
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginTenantOption {
  slug: string;
  name: string;
}

export type LoginResponse =
  | { accessToken: string; tenant?: LoginTenantOption }
  | { requiresTenantSelection: true; tenants: LoginTenantOption[] };

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  supervisor: "Supervisor",
  cajero: "Cajero",
  bodeguero: "Bodeguero",
};

/** Etiqueta legible para los roles del usuario autenticado. */
export function formatUserRoles(roles: readonly UserRole[]): string {
  if (roles.length === 0) {
    return "Sin rol";
  }
  return roles.map((role) => USER_ROLE_LABELS[role] ?? role).join(", ");
}

export function loginRequest(
  input: LoginInput,
  options?: { tenantSlug?: string | null; signal?: AbortSignal },
): Promise<LoginResponse> {
  const effectiveTenantSlug =
    options?.tenantSlug !== undefined
      ? options.tenantSlug
      : getSubdomainTenantSlug();
  return apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    json: input,
    auth: false,
    skipUnauthorizedHandler: true,
    tenantSlug: effectiveTenantSlug,
    signal: options?.signal,
  });
}

export function getMe(signal?: AbortSignal): Promise<AuthUser> {
  return apiRequest<AuthUser>("/auth/me", {
    auth: true,
    skipUnauthorizedHandler: true,
    signal,
  });
}
