"use client"

import { useMemo, useState } from "react"
import {
  CircleCheck,
  CircleOff,
  Pencil,
  Plus,
  Shield,
  UserCheck,
  Users,
} from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAsyncResource } from "@/hooks/use-async-resource"
import { USER_ROLE_LABELS, type UserRole } from "@/lib/api/auth"
import { USER_ROLES, listUsers, type UserSummary } from "@/lib/api/users"
import { formatDateTime } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"
import { SearchField } from "@/components/pos/shared/search-field"
import { UserCreateDialog } from "./user-create-dialog"
import { UserEditDialog } from "./user-edit-dialog"

const SKELETON_ROWS = [0, 1, 2, 3]

function UsersDirectory({
  currentUserId,
  canCreate,
  canUpdate,
  embedded = false,
}: {
  currentUserId: string
  canCreate: boolean
  canUpdate: boolean
  embedded?: boolean
}) {
  const [reloadToken, setReloadToken] = useState(0)
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState<"" | UserRole>("")

  const [createOpen, setCreateOpen] = useState(false)
  const [createSession, setCreateSession] = useState(0)

  const [editingUser, setEditingUser] = useState<UserSummary | null>(null)
  const [editSession, setEditSession] = useState(0)

  const resource = useAsyncResource(`users|${reloadToken}`, listUsers)

  const allUsers = useMemo(
    () => (resource.status === "ready" ? resource.data : []),
    [resource],
  )

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase()
    return allUsers.filter((item) => {
      if (roleFilter !== "" && !item.roles.includes(roleFilter)) {
        return false
      }
      if (query === "") {
        return true
      }
      if (item.email.toLowerCase().includes(query)) {
        return true
      }
      return item.roles.some(
        (role) =>
          role.toLowerCase().includes(query) ||
          USER_ROLE_LABELS[role].toLowerCase().includes(query),
      )
    })
  }, [allUsers, roleFilter, search])

  const hasFilters = search.trim() !== "" || roleFilter !== ""
  const anyDialogOpen = createOpen || editingUser !== null

  function reload() {
    setReloadToken((current) => current + 1)
  }

  function openCreateDialog() {
    setCreateSession((current) => current + 1)
    setCreateOpen(true)
  }

  function openEditDialog(user: UserSummary) {
    setEditingUser(user)
    setEditSession((current) => current + 1)
  }

  function clearFilters() {
    setSearch("")
    setRoleFilter("")
  }

  return (
    <div className="flex flex-col gap-6">
      {!embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-xl leading-7 font-semibold text-foreground">
            Usuarios
          </h1>
          {canCreate ? (
            <Button
              type="button"
              size="lg"
              variant={anyDialogOpen ? "secondary" : "primary"}
              onClick={openCreateDialog}
            >
              <Plus className="size-5" aria-hidden="true" />
              Nuevo usuario
            </Button>
          ) : null}
        </div>
      ) : null}

      <Card className="gap-4">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Cuentas registradas</CardTitle>
          {embedded && canCreate ? (
            <Button
              type="button"
              size="lg"
              variant={anyDialogOpen ? "secondary" : "primary"}
              onClick={openCreateDialog}
            >
              <Plus className="size-5" aria-hidden="true" />
              Nuevo usuario
            </Button>
          ) : null}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-60 flex-1 max-w-[480px]">
              <SearchField
                id="users-search"
                label="Buscar por correo o rol"
                placeholder="Buscar por correo o rol"
                value={search}
                onChange={setSearch}
              />
            </div>

            <div className="flex min-w-52 flex-col gap-2">
              <Label htmlFor="users-role-filter">Rol</Label>
              <Select
                id="users-role-filter"
                value={roleFilter}
                onChange={(event) =>
                  setRoleFilter(event.target.value as "" | UserRole)
                }
              >
                <option value="">Todos los roles</option>
                {USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {USER_ROLE_LABELS[role]}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {resource.status === "loading" ? (
            <div aria-busy="true">
              <span className="sr-only">Cargando usuarios</span>
              <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Correo</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Creado</TableHead>
                  {canUpdate ? (
                    <TableHead className="text-right">Acciones</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {SKELETON_ROWS.map((row) => (
                  <TableRow key={row}>
                    <TableCell>
                      <div className="h-4 w-52 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <div className="h-6 w-24 rounded-full bg-surface-muted" />
                        <div className="h-6 w-16 rounded-full bg-surface-muted" />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="h-6 w-20 rounded-full bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-4 w-32 rounded-sm bg-surface-muted" />
                    </TableCell>
                    {canUpdate ? (
                      <TableCell className="text-right">
                        <div className="ml-auto size-11 rounded-md bg-surface-muted" />
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          ) : resource.status === "error" ? (
            <ErrorState message={resource.message} onRetry={reload} />
          ) : allUsers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Sin usuarios registrados"
              description="Todavía no hay cuentas registradas en el sistema."
              action={
                canCreate ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={openCreateDialog}
                  >
                    Nuevo usuario
                  </Button>
                ) : undefined
              }
            />
          ) : filteredUsers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Sin coincidencias"
              description="Ningún usuario coincide con el correo o rol seleccionado."
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={clearFilters}
                >
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Correo</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Creado</TableHead>
                    {canUpdate ? (
                      <TableHead className="text-right">Acciones</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.map((item) => {
                    const isSelf = item.id === currentUserId

                    return (
                      <TableRow key={item.id}>
                        <TableCell className="text-sm text-foreground">
                          <div className="flex items-center gap-2">
                            <span>{item.email}</span>
                            {isSelf ? (
                              <Badge variant="neutral">
                                <UserCheck aria-hidden="true" />
                                Tu cuenta
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-normal">
                          <div className="flex flex-wrap gap-1">
                            {item.roles.map((role) => (
                              <Badge
                                key={role}
                                variant={role === "admin" ? "outline" : "neutral"}
                              >
                                {role === "admin" ? (
                                  <Shield aria-hidden="true" />
                                ) : null}
                                {USER_ROLE_LABELS[role] ?? role}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>

                        <TableCell>
                          {item.activo ? (
                            <Badge variant="success">
                              <CircleCheck aria-hidden="true" />
                              Activo
                            </Badge>
                          ) : (
                            <Badge variant="neutral">
                              <CircleOff aria-hidden="true" />
                              Inactivo
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-sm text-text-secondary tabular-nums">
                          {formatDateTime(item.createdAt)}
                        </TableCell>

                        {canUpdate ? (
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Editar ${item.email}`}
                              onClick={() => openEditDialog(item)}
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Button>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>

              <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-t border-border px-3 pt-2 text-sm leading-5 text-text-secondary tabular-nums">
                <span>
                  Mostrando {filteredUsers.length} de {allUsers.length}{" "}
                  {allUsers.length === 1 ? "usuario" : "usuarios"}
                </span>
                {hasFilters ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="lg"
                    onClick={clearFilters}
                  >
                    Limpiar filtros
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {canCreate ? (
        <UserCreateDialog
          key={createSession}
          open={createOpen}
          onOpenChange={setCreateOpen}
          onCreated={reload}
        />
      ) : null}

      {canUpdate && editingUser !== null ? (
        <UserEditDialog
          key={editSession}
          open={true}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) {
              setEditingUser(null)
            }
          }}
          user={editingUser}
          isSelf={editingUser.id === currentUserId}
          onSaved={reload}
        />
      ) : null}
    </div>
  )
}

/**
 * Pantalla de gestión de usuarios (`/usuarios`).
 * Solo monta `UsersDirectory` (y por tanto solo llama a `GET /users`) cuando
 * el usuario autenticado posee el permiso `users:read`.
 */
export function UsersManagement({ embedded = false }: { embedded?: boolean }) {
  const { user, hasPermission } = useAuth()

  if (user === null || !hasPermission("users:read")) {
    return (
      <RestrictedAccess description="No tienes permisos para ver ni administrar cuentas de usuario." />
    )
  }

  return (
    <UsersDirectory
      currentUserId={user.id}
      canCreate={hasPermission("users:create")}
      canUpdate={hasPermission("users:update")}
      embedded={embedded}
    />
  )
}
