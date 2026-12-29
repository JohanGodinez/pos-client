"use client"

import { useMemo, useState, type FormEvent } from "react"
import { Eye, EyeOff, Loader2, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import type { UserRole } from "@/lib/api/auth"
import { getErrorMessage } from "@/lib/api/client"
import {
  updateUser,
  type UpdateUserInput,
  type UserSummary,
} from "@/lib/api/users"
import { formatDateTime } from "@/lib/format"
import { FieldError } from "@/components/pos/shared/field-error"
import { UserRolesField } from "./user-roles-field"

const FORM_ID = "user-edit-form"
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 4096

type EditUserErrors = Partial<Record<"roles" | "password", string>>

function sameRoles(a: readonly UserRole[], b: readonly UserRole[]): boolean {
  if (a.length !== b.length) {
    return false
  }
  const setA = new Set(a)
  return b.every((role) => setA.has(role))
}

/**
 * Diálogo para editar roles, estado y contraseña opcional (`PATCH /users/:id`).
 * Se monta con `key` distinta en cada apertura para arrancar con el usuario actual.
 */
export function UserEditDialog({
  open,
  onOpenChange,
  user,
  isSelf,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: UserSummary
  /** `true` si la cuenta editada pertenece al usuario autenticado actual. */
  isSelf: boolean
  onSaved: () => void
}) {
  const [roles, setRoles] = useState<UserRole[]>(user.roles)
  const [activo, setActivo] = useState<boolean>(user.activo)
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<EditUserErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const rolesChanged = useMemo(
    () => !sameRoles(roles, user.roles),
    [roles, user.roles],
  )
  const activeChanged = !isSelf && activo !== user.activo
  const passwordChanged = password.length > 0
  const isDirty = rolesChanged || activeChanged || passwordChanged

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const nextErrors: EditUserErrors = {}
    if (roles.length === 0) {
      nextErrors.roles = "Debe asignar al menos un rol."
    }
    if (isSelf && !roles.includes("admin")) {
      nextErrors.roles = "No puedes quitarte tu propio rol de administrador."
    }
    // No se recorta la contraseña para respetar espacios intencionales.
    if (password.length > 0 && password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = "La contraseña debe tener al menos 8 caracteres."
    } else if (password.length > MAX_PASSWORD_LENGTH) {
      nextErrors.password = "La contraseña no puede superar los 4096 caracteres."
    }

    setErrors(nextErrors)
    setServerError(null)
    if (Object.keys(nextErrors).length > 0 || !isDirty) {
      return
    }

    const payload: UpdateUserInput = {}
    if (rolesChanged) {
      payload.roles = roles
    }
    if (activeChanged) {
      payload.activo = activo
    }
    if (passwordChanged) {
      payload.password = password
    }

    setIsSaving(true)
    try {
      await updateUser(user.id, payload)
      onSaved()
      onOpenChange(false)
    } catch (error) {
      setServerError(getErrorMessage(error))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      disablePointerDismissal={isDirty}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Editar usuario</DialogTitle>
          <DialogDescription>
            Actualiza los roles, el estado de acceso o restablece la contraseña
            de la cuenta.
          </DialogDescription>
        </DialogHeader>

        {isSelf ? (
          <div
            role="note"
            className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-tint p-3 text-sm leading-5 text-warning"
          >
            <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
            <p>
              Esta es tu propia cuenta. Por seguridad no puedes desactivarla ni
              quitarte el rol de administrador.
            </p>
          </div>
        ) : null}

        <form
          id={FORM_ID}
          className="flex flex-col gap-4"
          onSubmit={handleSubmit}
          noValidate
        >
          {serverError !== null ? <FieldError>{serverError}</FieldError> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="user-edit-email">Correo electrónico</Label>
              <Input
                id="user-edit-email"
                type="email"
                readOnly
                value={user.email}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="user-edit-created-at">Creado</Label>
              <Input
                id="user-edit-created-at"
                type="text"
                readOnly
                className="tabular-nums"
                value={formatDateTime(user.createdAt)}
              />
            </div>
          </div>

          <UserRolesField
            idPrefix="user-edit"
            selected={roles}
            disabled={isSaving}
            error={errors.roles}
            lockedRole={isSelf ? "admin" : undefined}
            lockedNotice={
              isSelf
                ? "No puedes quitarte tu propio rol de administrador."
                : undefined
            }
            onChange={(nextRoles) => {
              setRoles(nextRoles)
              if (errors.roles && nextRoles.length > 0) {
                setErrors((current) => ({ ...current, roles: undefined }))
              }
            }}
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Switch
                id="user-edit-active"
                checked={isSelf ? true : activo}
                disabled={isSaving || isSelf}
                aria-describedby={isSelf ? "user-edit-active-note" : undefined}
                onCheckedChange={(checked) => {
                  if (!isSelf) {
                    setActivo(checked)
                  }
                }}
              />
              <Label htmlFor="user-edit-active">
                {(isSelf ? true : activo) ? "Cuenta activa" : "Cuenta inactiva"}
              </Label>
            </div>
            {isSelf ? (
              <p
                id="user-edit-active-note"
                className="text-xs leading-4 text-text-secondary"
              >
                No puedes desactivar tu propia cuenta.
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="user-edit-password">
              Nueva contraseña (opcional)
            </Label>
            <div className="relative">
              <Input
                id="user-edit-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="pr-12"
                placeholder="Dejar vacío para mantener la actual"
                value={password}
                disabled={isSaving}
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={
                  errors.password
                    ? "user-edit-password-error"
                    : "user-edit-password-help"
                }
                onChange={(event) => {
                  setPassword(event.target.value)
                  if (errors.password) {
                    setErrors((current) => ({
                      ...current,
                      password: undefined,
                    }))
                  }
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute top-1/2 right-0 -translate-y-1/2"
                disabled={isSaving}
                aria-label={
                  showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                }
                onClick={() => setShowPassword((current) => !current)}
              >
                {showPassword ? (
                  <EyeOff className="size-5" aria-hidden="true" />
                ) : (
                  <Eye className="size-5" aria-hidden="true" />
                )}
              </Button>
            </div>
            {errors.password ? (
              <FieldError id="user-edit-password-error">
                {errors.password}
              </FieldError>
            ) : (
              <p
                id="user-edit-password-help"
                className="text-xs leading-4 text-text-secondary"
              >
                Si completas este campo, debe tener al menos 8 caracteres.
              </p>
            )}
          </div>
        </form>

        <DialogFooter>
          <DialogClose disabled={isSaving}>Cancelar</DialogClose>
          <Button
            type="submit"
            form={FORM_ID}
            size="lg"
            disabled={isSaving || !isDirty}
          >
            {isSaving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Guardar cambios
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
