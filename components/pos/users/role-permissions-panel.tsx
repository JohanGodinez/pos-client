"use client"

import { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  Check,
  CircleCheck,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Shield,
  ShieldAlert,
} from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAsyncResource } from "@/hooks/use-async-resource"
import {
  USER_ROLE_LABELS,
  type Permission,
  type UserRole,
} from "@/lib/api/auth"
import { getErrorMessage } from "@/lib/api/client"
import {
  PERMISSION_MODULE_LABELS,
  PERMISSION_MODULE_ORDER,
  REQUIRED_ADMIN_PERMISSIONS,
  getRolePermissions,
  sortPermissions,
  updateRolePermissions,
  type PermissionAction,
  type PermissionCatalogItem,
  type PermissionModule,
  type RolePermissionsResponse,
} from "@/lib/api/roles"
import { USER_ROLES } from "@/lib/api/users"
import { cn } from "@/lib/utils"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"

type MatrixColumnKey = "read" | "create" | "update" | "remove"

interface MatrixColumn {
  key: MatrixColumnKey
  label: string
  actions: readonly PermissionAction[]
}

const MATRIX_COLUMNS: readonly MatrixColumn[] = [
  { key: "read", label: "Leer", actions: ["read"] },
  { key: "create", label: "Crear", actions: ["create"] },
  { key: "update", label: "Editar", actions: ["update"] },
  { key: "remove", label: "Eliminar / Anular", actions: ["delete", "void"] },
]

const REQUIRED_ADMIN_SET = new Set<Permission>(REQUIRED_ADMIN_PERMISSIONS)
const SKELETON_ROWS = [0, 1, 2, 3, 4]

function arePermissionSetsEqual(
  a: readonly Permission[],
  b: readonly Permission[],
): boolean {
  const sortedA = sortPermissions(a)
  const sortedB = sortPermissions(b)
  if (sortedA.length !== sortedB.length) {
    return false
  }
  return sortedA.every((permission, index) => permission === sortedB[index])
}

function buildMatrixRows(catalog: readonly PermissionCatalogItem[]): Array<{
  module: PermissionModule
  label: string
  cells: Record<MatrixColumnKey, PermissionCatalogItem[]>
}> {
  const modulesPresent = new Set<PermissionModule>(
    catalog.map((item) => item.module),
  )
  const orderedModules = PERMISSION_MODULE_ORDER.filter((module) =>
    modulesPresent.has(module),
  )

  return orderedModules.map((module) => {
    const moduleItems = catalog.filter((item) => item.module === module)
    const cells: Record<MatrixColumnKey, PermissionCatalogItem[]> = {
      read: [],
      create: [],
      update: [],
      remove: [],
    }

    for (const column of MATRIX_COLUMNS) {
      cells[column.key] = moduleItems.filter((item) =>
        column.actions.includes(item.action),
      )
    }

    return {
      module,
      label: PERMISSION_MODULE_LABELS[module],
      cells,
    }
  })
}

function RolePermissionsMatrixSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">Cargando permisos por rol</span>
      <div className="grid gap-2 rounded-lg bg-surface-muted p-1 sm:grid-cols-2 lg:grid-cols-4">
        {USER_ROLES.map((role) => (
          <div key={role} className="h-12 rounded-md bg-surface" />
        ))}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Módulo</TableHead>
            {MATRIX_COLUMNS.map((column) => (
              <TableHead key={column.key}>{column.label}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {SKELETON_ROWS.map((row) => (
            <TableRow key={row}>
              <TableCell>
                <div className="h-4 w-24 rounded-sm bg-surface-muted" />
              </TableCell>
              {MATRIX_COLUMNS.map((column) => (
                <TableCell key={column.key}>
                  <div className="h-11 w-40 rounded-md bg-surface-muted" />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function RolePermissionsEditor({
  initialData,
  currentUserRoles,
  canUpdate,
  refreshSession,
}: {
  initialData: RolePermissionsResponse
  currentUserRoles: readonly UserRole[]
  canUpdate: boolean
  refreshSession: () => Promise<unknown>
}) {
  const [selectedRole, setSelectedRole] = useState<UserRole>("admin")
  const [savedRoles, setSavedRoles] = useState<Record<UserRole, Permission[]>>(
    () => ({
      admin: sortPermissions(initialData.roles.admin ?? []),
      supervisor: sortPermissions(initialData.roles.supervisor ?? []),
      cajero: sortPermissions(initialData.roles.cajero ?? []),
      bodeguero: sortPermissions(initialData.roles.bodeguero ?? []),
    }),
  )
  const [drafts, setDrafts] = useState<Partial<Record<UserRole, Permission[]>>>(
    {},
  )
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<{
    role: UserRole
    message: string
  } | null>(null)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (saveSuccess === null) {
      return
    }
    const timer = window.setTimeout(() => {
      setSaveSuccess(null)
    }, 4000)
    return () => {
      window.clearTimeout(timer)
    }
  }, [saveSuccess])

  const matrixRows = useMemo(
    () => buildMatrixRows(initialData.catalog),
    [initialData.catalog],
  )
  const totalPermissions = initialData.catalog.length

  const activePermissions = useMemo(
    () => drafts[selectedRole] ?? savedRoles[selectedRole] ?? [],
    [drafts, savedRoles, selectedRole],
  )
  const activePermissionSet = useMemo(
    () => new Set<Permission>(activePermissions),
    [activePermissions],
  )
  const isDirty = !arePermissionSetsEqual(
    activePermissions,
    savedRoles[selectedRole] ?? [],
  )

  function getRoleDraftCount(role: UserRole): number {
    const permissions = drafts[role] ?? savedRoles[role] ?? []
    return permissions.length
  }

  function hasRolePendingChanges(role: UserRole): boolean {
    const draft = drafts[role]
    if (draft === undefined) {
      return false
    }
    return !arePermissionSetsEqual(draft, savedRoles[role] ?? [])
  }

  function selectRole(role: UserRole) {
    if (isSaving) {
      return
    }
    setSelectedRole(role)
    setSaveError(null)
    setSaveSuccess(null)
  }

  function togglePermission(permission: Permission, checked: boolean) {
    if (!canUpdate || isSaving) {
      return
    }
    if (selectedRole === "admin" && REQUIRED_ADMIN_SET.has(permission)) {
      return
    }

    const base = drafts[selectedRole] ?? savedRoles[selectedRole] ?? []
    const nextSet = new Set<Permission>(base)
    if (checked) {
      nextSet.add(permission)
    } else {
      nextSet.delete(permission)
    }
    const nextList = sortPermissions(Array.from(nextSet))
    const unchanged = arePermissionSetsEqual(
      nextList,
      savedRoles[selectedRole] ?? [],
    )

    setSaveError(null)
    setSaveSuccess(null)
    setDrafts((current) => {
      if (unchanged) {
        if (!(selectedRole in current)) {
          return current
        }
        const rest = { ...current }
        delete rest[selectedRole]
        return rest
      }
      return { ...current, [selectedRole]: nextList }
    })
  }

  function handleDiscard() {
    if (!canUpdate || isSaving || !isDirty) {
      return
    }
    setSaveError(null)
    setSaveSuccess(null)
    setDrafts((current) => {
      if (!(selectedRole in current)) {
        return current
      }
      const rest = { ...current }
      delete rest[selectedRole]
      return rest
    })
  }

  async function handleSave() {
    if (!canUpdate || isSaving || !isDirty) {
      return
    }

    const roleToSave = selectedRole
    const permissionsToSave = sortPermissions(activePermissions)

    setIsSaving(true)
    setSaveError(null)
    setSaveSuccess(null)

    try {
      const response = await updateRolePermissions(
        roleToSave,
        permissionsToSave,
      )
      const persisted = sortPermissions(response.permissions)

      setSavedRoles((current) => ({
        ...current,
        [roleToSave]: persisted,
      }))
      setDrafts((current) => {
        if (!(roleToSave in current)) {
          return current
        }
        const rest = { ...current }
        delete rest[roleToSave]
        return rest
      })

      if (currentUserRoles.includes(roleToSave)) {
        await refreshSession()
      }

      setSaveSuccess(
        `Permisos de ${USER_ROLE_LABELS[roleToSave]} guardados correctamente.`,
      )
    } catch (error) {
      setSaveError({
        role: roleToSave,
        message: getErrorMessage(error),
      })
    } finally {
      setIsSaving(false)
    }
  }

  if (initialData.catalog.length === 0) {
    return (
      <EmptyState
        icon={Shield}
        title="Sin permisos configurables"
        description="El servidor no devolvió permisos disponibles para administrar."
      />
    )
  }

  const requiredAdminLabels = initialData.catalog
    .filter((item) => REQUIRED_ADMIN_SET.has(item.key))
    .map((item) => item.label)
  const showSaveError = saveError !== null && saveError.role === selectedRole

  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label="Seleccionar rol"
        className="grid gap-2 rounded-lg border border-border bg-surface-muted p-1 sm:grid-cols-2 lg:grid-cols-4"
      >
        {USER_ROLES.map((role) => {
          const isSelected = role === selectedRole
          const count = getRoleDraftCount(role)
          const rolePending = hasRolePendingChanges(role)

          return (
            <button
              key={role}
              type="button"
              aria-pressed={isSelected}
              disabled={isSaving}
              onClick={() => selectRole(role)}
              className={cn(
                "flex min-h-12 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
                isSelected
                  ? "bg-surface text-foreground shadow-sm"
                  : "bg-transparent text-text-secondary hover:bg-surface hover:text-foreground",
              )}
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm leading-5 font-semibold">
                  {USER_ROLE_LABELS[role]}
                </span>
                {rolePending ? (
                  <span className="text-xs leading-4 font-normal text-warning">
                    Sin guardar
                  </span>
                ) : null}
              </span>
              <Badge
                variant={isSelected ? "outline" : "neutral"}
                className="tabular-nums"
              >
                {count}/{totalPermissions}
              </Badge>
            </button>
          )
        })}
      </div>

      {!canUpdate ? (
        <div
          role="note"
          className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted p-3 text-sm leading-5 text-text-secondary"
        >
          <Lock className="size-5 shrink-0" aria-hidden="true" />
          <p>
            Modo de solo lectura. Solo las cuentas con permiso para editar
            usuarios y permisos pueden modificar esta matriz.
          </p>
        </div>
      ) : selectedRole === "admin" ? (
        <div
          role="note"
          className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-tint p-3 text-sm leading-5 text-warning"
        >
          <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
          <p>
            El rol {USER_ROLE_LABELS.admin} debe conservar{" "}
            {requiredAdminLabels.length > 0
              ? requiredAdminLabels.map((label) => `«${label}»`).join(" y ")
              : "los permisos de lectura y edición de usuarios"}{" "}
            para evitar bloquear la administración del sistema.
          </p>
        </div>
      ) : null}

      {saveSuccess !== null ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-success-border bg-success-tint p-3 text-sm leading-5 text-success"
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden="true" />
          <span>{saveSuccess}</span>
        </div>
      ) : null}

      {showSaveError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger-border bg-danger-tint p-3 text-sm leading-5 text-danger"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
            <span>{saveError.message}</span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            disabled={isSaving || !isDirty}
            onClick={() => void handleSave()}
          >
            Reintentar
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base leading-6 font-semibold text-foreground">
            Permisos de {USER_ROLE_LABELS[selectedRole]}
          </h2>
          <Badge variant="neutral" className="tabular-nums">
            {activePermissions.length} de {totalPermissions} activos
          </Badge>
          {isDirty ? (
            <Badge variant="warning">Cambios sin guardar</Badge>
          ) : null}
        </div>

        {canUpdate ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={!isDirty || isSaving}
              onClick={handleDiscard}
            >
              <RotateCcw className="size-5" aria-hidden="true" />
              Descartar cambios
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={!isDirty || isSaving}
              onClick={() => void handleSave()}
            >
              {isSaving ? (
                <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-5" aria-hidden="true" />
              )}
              Guardar permisos
            </Button>
          </div>
        ) : null}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="min-w-36">
              Módulo
            </TableHead>
            {MATRIX_COLUMNS.map((column) => (
              <TableHead key={column.key} scope="col" className="min-w-44">
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {matrixRows.map((row) => (
            <TableRow key={row.module} className="hover:bg-surface">
              <th
                scope="row"
                className="px-3 py-3 text-left align-middle text-sm leading-5 font-semibold whitespace-nowrap text-foreground"
              >
                {row.label}
              </th>

              {MATRIX_COLUMNS.map((column) => {
                const items = row.cells[column.key]

                if (items.length === 0) {
                  return (
                    <TableCell
                      key={column.key}
                      className="py-2 text-text-muted"
                    >
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">No aplica</span>
                    </TableCell>
                  )
                }

                return (
                  <TableCell
                    key={column.key}
                    className="py-2 align-middle whitespace-normal"
                  >
                    <div className="flex flex-col gap-1">
                      {items.map((item) => {
                        const isChecked = activePermissionSet.has(item.key)
                        const isAdminLocked =
                          selectedRole === "admin" &&
                          REQUIRED_ADMIN_SET.has(item.key)
                        const isDisabled = !canUpdate || isSaving || isAdminLocked
                        const inputId = `role-perm-${selectedRole}-${item.key.replace(":", "-")}`
                        const noteId = isAdminLocked
                          ? `${inputId}-locked-note`
                          : undefined

                        return (
                          <label
                            key={item.key}
                            htmlFor={inputId}
                            className={cn(
                              "flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 transition-colors duration-[120ms]",
                              isDisabled
                                ? "cursor-not-allowed border-border bg-surface-muted text-text-secondary"
                                : isChecked
                                  ? "cursor-pointer border-primary bg-primary-tint text-foreground"
                                  : "cursor-pointer border-border-control bg-surface text-foreground hover:bg-surface-muted",
                            )}
                          >
                            <input
                              id={inputId}
                              type="checkbox"
                              className="peer sr-only"
                              checked={isChecked}
                              disabled={isDisabled}
                              aria-describedby={noteId}
                              onChange={(event) =>
                                togglePermission(item.key, event.target.checked)
                              }
                            />
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex size-5 shrink-0 items-center justify-center rounded-sm border transition-colors duration-[120ms] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
                                isChecked && isDisabled
                                  ? "border-text-disabled bg-text-disabled text-primary-foreground"
                                  : isChecked
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : isDisabled
                                      ? "border-border bg-surface-muted text-text-disabled"
                                      : "border-border-control bg-surface text-transparent",
                              )}
                            >
                              {isChecked ? (
                                <Check className="size-4" aria-hidden="true" />
                              ) : null}
                            </span>
                            <span className="flex min-w-0 flex-col">
                              <span className="text-sm leading-5 font-normal">
                                {item.label}
                              </span>
                              {isAdminLocked ? (
                                <span
                                  id={noteId}
                                  className="inline-flex items-center gap-1 text-xs leading-4 text-text-secondary"
                                >
                                  <Lock
                                    className="size-4 shrink-0"
                                    aria-hidden="true"
                                  />
                                  Obligatorio
                                </span>
                              ) : null}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function RolePermissionsContent({
  currentUserRoles,
  canUpdate,
  refreshSession,
}: {
  currentUserRoles: readonly UserRole[]
  canUpdate: boolean
  refreshSession: () => Promise<unknown>
}) {
  const [reloadToken, setReloadToken] = useState(0)

  const resource = useAsyncResource(
    `role-permissions|${reloadToken}`,
    getRolePermissions,
  )

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Permisos por rol</CardTitle>
        <CardDescription>
          Configura las acciones disponibles para cada rol en los distintos
          módulos del sistema.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {resource.status === "loading" ? (
          <RolePermissionsMatrixSkeleton />
        ) : resource.status === "error" ? (
          <ErrorState
            message={resource.message}
            onRetry={() => setReloadToken((current) => current + 1)}
          />
        ) : (
          <RolePermissionsEditor
            key={reloadToken}
            initialData={resource.data}
            currentUserRoles={currentUserRoles}
            canUpdate={canUpdate}
            refreshSession={refreshSession}
          />
        )}
      </CardContent>
    </Card>
  )
}

/**
 * Panel de administración de permisos por rol conectado a
 * `GET /roles/permissions` y `PUT /roles/:role/permissions`.
 * Solo monta la consulta cuando la sesión posee `users:read`.
 */
export function RolePermissionsPanel() {
  const { user, hasPermission, refreshSession } = useAuth()

  if (user === null || !hasPermission("users:read")) {
    return (
      <RestrictedAccess description="No tienes permisos para consultar ni administrar los permisos por rol." />
    )
  }

  return (
    <RolePermissionsContent
      currentUserRoles={user.roles}
      canUpdate={hasPermission("users:update")}
      refreshSession={refreshSession}
    />
  )
}
