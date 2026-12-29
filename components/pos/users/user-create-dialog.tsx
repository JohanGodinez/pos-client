"use client"

import { useMemo, useState, type FormEvent } from "react"
import { Eye, EyeOff, Loader2 } from "lucide-react"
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
import type { UserRole } from "@/lib/api/auth"
import { ApiError, getErrorMessage } from "@/lib/api/client"
import { createUser } from "@/lib/api/users"
import { FieldError } from "@/components/pos/shared/field-error"
import { UserRolesField } from "./user-roles-field"

const FORM_ID = "user-create-form"
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 4096

type CreateUserErrors = Partial<Record<"email" | "password" | "roles", string>>

function validateCreateUser(
  email: string,
  password: string,
  roles: UserRole[],
): CreateUserErrors {
  const errors: CreateUserErrors = {}
  const normalizedEmail = email.trim()

  if (normalizedEmail === "") {
    errors.email = "El correo electrónico es obligatorio."
  } else if (!EMAIL_PATTERN.test(normalizedEmail)) {
    errors.email = "Introduce un correo electrónico válido."
  }

  // No se recorta la contraseña para respetar espacios intencionales.
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = "La contraseña debe tener al menos 8 caracteres."
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.password = "La contraseña no puede superar los 4096 caracteres."
  }

  if (roles.length === 0) {
    errors.roles = "Debe asignar al menos un rol."
  }

  return errors
}

/**
 * Diálogo para registrar una nueva cuenta de usuario (`POST /users`).
 * Se monta con `key` distinta en cada apertura para arrancar limpio.
 */
export function UserCreateDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: () => void
}) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [roles, setRoles] = useState<UserRole[]>([])
  const [errors, setErrors] = useState<CreateUserErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const isDirty = useMemo(
    () => email !== "" || password !== "" || roles.length > 0,
    [email, password, roles],
  )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const nextErrors = validateCreateUser(email, password, roles)
    setErrors(nextErrors)
    setServerError(null)
    if (Object.keys(nextErrors).length > 0) {
      return
    }

    setIsSaving(true)
    try {
      await createUser({
        email: email.trim().toLowerCase(),
        password,
        roles,
      })
      onCreated()
      onOpenChange(false)
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 409) {
        setErrors({
          email: "Ya existe un usuario registrado con este correo electrónico.",
        })
      } else {
        setServerError(getErrorMessage(error))
      }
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
          <DialogTitle>Nuevo usuario</DialogTitle>
          <DialogDescription>
            Crea una cuenta con su correo electrónico, contraseña inicial y al
            menos un rol asignado.
          </DialogDescription>
        </DialogHeader>

        <form
          id={FORM_ID}
          className="flex flex-col gap-4"
          onSubmit={handleSubmit}
          noValidate
        >
          {serverError !== null ? <FieldError>{serverError}</FieldError> : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="user-create-email">Correo electrónico</Label>
            <Input
              id="user-create-email"
              type="email"
              autoComplete="off"
              placeholder="persona@negocio.com"
              value={email}
              disabled={isSaving}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={
                errors.email ? "user-create-email-error" : undefined
              }
              onChange={(event) => {
                setEmail(event.target.value)
                if (errors.email) {
                  setErrors((current) => ({ ...current, email: undefined }))
                }
              }}
            />
            {errors.email ? (
              <FieldError id="user-create-email-error">
                {errors.email}
              </FieldError>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="user-create-password">Contraseña</Label>
            <div className="relative">
              <Input
                id="user-create-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="pr-12"
                placeholder="Mínimo 8 caracteres"
                value={password}
                disabled={isSaving}
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={
                  errors.password
                    ? "user-create-password-error"
                    : "user-create-password-help"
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
              <FieldError id="user-create-password-error">
                {errors.password}
              </FieldError>
            ) : (
              <p
                id="user-create-password-help"
                className="text-xs leading-4 text-text-secondary"
              >
                Mínimo 8 caracteres.
              </p>
            )}
          </div>

          <UserRolesField
            idPrefix="user-create"
            selected={roles}
            disabled={isSaving}
            error={errors.roles}
            onChange={(nextRoles) => {
              setRoles(nextRoles)
              if (errors.roles && nextRoles.length > 0) {
                setErrors((current) => ({ ...current, roles: undefined }))
              }
            }}
          />
        </form>

        <DialogFooter>
          <DialogClose disabled={isSaving}>Cancelar</DialogClose>
          <Button type="submit" form={FORM_ID} size="lg" disabled={isSaving}>
            {isSaving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Crear usuario
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
