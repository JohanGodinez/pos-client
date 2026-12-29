/**
 * Contrato de administración de permisos por rol de `pos-api`:
 * `GET /roles/permissions` y `PUT /roles/:role/permissions`.
 */
import { PERMISSION_VALUES, type Permission, type UserRole } from "./auth";
import { apiRequest } from "./client";

export type PermissionModule =
  | "catalog"
  | "inventory"
  | "sales"
  | "cash"
  | "users";

export type PermissionAction = "read" | "create" | "update" | "delete" | "void";

export interface PermissionCatalogItem {
  key: Permission;
  module: PermissionModule;
  action: PermissionAction;
  label: string;
}

export interface RolePermissionsResponse {
  catalog: PermissionCatalogItem[];
  roles: Record<UserRole, Permission[]>;
}

export interface UpdateRolePermissionsResponse {
  role: UserRole;
  permissions: Permission[];
}

/** Permisos que el rol `admin` nunca puede perder (alineado con `pos-api`). */
export const REQUIRED_ADMIN_PERMISSIONS: readonly Permission[] = [
  "users:read",
  "users:update",
];

/** Orden oficial de módulos para la matriz de permisos. */
export const PERMISSION_MODULE_ORDER: readonly PermissionModule[] = [
  "catalog",
  "inventory",
  "sales",
  "cash",
  "users",
];

export const PERMISSION_MODULE_LABELS: Record<PermissionModule, string> = {
  catalog: "Catálogo",
  inventory: "Inventario",
  sales: "Ventas",
  cash: "Caja",
  users: "Usuarios",
};

const PERMISSION_ORDER = new Map<Permission, number>(
  PERMISSION_VALUES.map((permission, index) => [permission, index]),
);

/** Elimina duplicados y ordena los permisos según `PERMISSION_VALUES`. */
export function sortPermissions(
  permissions: readonly Permission[],
): Permission[] {
  const unique = new Set(permissions);
  return Array.from(unique).sort(
    (a, b) => (PERMISSION_ORDER.get(a) ?? 0) - (PERMISSION_ORDER.get(b) ?? 0),
  );
}

export function getRolePermissions(
  signal?: AbortSignal,
): Promise<RolePermissionsResponse> {
  return apiRequest<RolePermissionsResponse>("/roles/permissions", {
    signal,
  });
}

export function updateRolePermissions(
  role: UserRole,
  permissions: readonly Permission[],
): Promise<UpdateRolePermissionsResponse> {
  return apiRequest<UpdateRolePermissionsResponse>(
    `/roles/${encodeURIComponent(role)}/permissions`,
    {
      method: "PUT",
      json: {
        permissions: sortPermissions(permissions),
      },
    },
  );
}
