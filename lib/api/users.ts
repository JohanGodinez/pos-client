/**
 * Endpoints de gestión de usuarios de `pos-api`: `GET /users`, `POST /users` y
 * `PATCH /users/:id`.
 *
 * Exclusivos para cuentas con rol `admin`.
 */
import type { UserRole } from "./auth";
import { apiRequest } from "./client";

/** Lista ordenada de roles válidos según el backend (`userRoleValues`). */
export const USER_ROLES: readonly UserRole[] = [
  "admin",
  "supervisor",
  "cajero",
  "bodeguero",
];

/** Datos públicos de una cuenta de usuario (nunca incluye `passwordHash`). */
export interface UserSummary {
  id: string;
  email: string;
  activo: boolean;
  roles: UserRole[];
  createdAt: string;
}

export interface CreateUserInput {
  email: string;
  password: string;
  roles: UserRole[];
}

export interface UpdateUserInput {
  roles?: UserRole[];
  activo?: boolean;
  password?: string;
}

export function listUsers(signal?: AbortSignal): Promise<UserSummary[]> {
  return apiRequest<UserSummary[]>("/users", {
    signal,
  });
}

export function createUser(input: CreateUserInput): Promise<UserSummary> {
  return apiRequest<UserSummary>("/users", {
    method: "POST",
    json: input,
  });
}

export function updateUser(
  id: string,
  input: UpdateUserInput,
): Promise<UserSummary> {
  return apiRequest<UserSummary>(`/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    json: input,
  });
}
