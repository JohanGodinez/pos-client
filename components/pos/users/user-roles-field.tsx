"use client"

import { Check } from "lucide-react"
import { USER_ROLE_LABELS, type UserRole } from "@/lib/api/auth"
import { USER_ROLES } from "@/lib/api/users"
import { cn } from "@/lib/utils"
import { FieldError } from "@/components/pos/shared/field-error"

/**
 * Selector múltiple de roles con casillas táctiles de 44 px de alto mínimo y
 * caja visual de 20×20 px (`DESIGN.md`, sección 6).
 */
export function UserRolesField({
  idPrefix,
  selected,
  onChange,
  error,
  lockedRole,
  lockedNotice,
  disabled = false,
}: {
  idPrefix: string
  selected: UserRole[]
  onChange: (roles: UserRole[]) => void
  error?: string
  /** Rol que no se puede desmarcar (por ejemplo, `admin` en la propia cuenta). */
  lockedRole?: UserRole
  /** Aviso en español mostrado bajo el grupo cuando hay un rol bloqueado. */
  lockedNotice?: string
  disabled?: boolean
}) {
  const errorId = `${idPrefix}-roles-error`
  const noticeId = `${idPrefix}-roles-notice`
  const describedBy =
    [error ? errorId : null, lockedNotice ? noticeId : null]
      .filter((value): value is string => value !== null)
      .join(" ") || undefined

  function toggleRole(role: UserRole, checked: boolean) {
    if (disabled || role === lockedRole) {
      return
    }
    if (checked) {
      if (!selected.includes(role)) {
        onChange([...selected, role])
      }
      return
    }
    onChange(selected.filter((item) => item !== role))
  }

  return (
    <fieldset
      className="flex flex-col gap-2"
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
    >
      <legend className="text-sm leading-5 font-semibold text-foreground">
        Roles (selecciona al menos uno)
      </legend>

      <div className="grid gap-2 sm:grid-cols-2">
        {USER_ROLES.map((role) => {
          const isChecked = selected.includes(role)
          const isLocked = role === lockedRole
          const isOptionDisabled = disabled || isLocked
          const inputId = `${idPrefix}-role-${role}`

          return (
            <label
              key={role}
              htmlFor={inputId}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-md border px-3 transition-colors duration-[120ms]",
                isOptionDisabled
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
                disabled={isOptionDisabled}
                onChange={(event) => toggleRole(role, event.target.checked)}
              />
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-sm border transition-colors duration-[120ms] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
                  isChecked && isOptionDisabled
                    ? "border-text-disabled bg-text-disabled text-primary-foreground"
                    : isChecked
                      ? "border-primary bg-primary text-primary-foreground"
                      : isOptionDisabled
                        ? "border-border bg-surface-muted text-text-disabled"
                        : "border-border-control bg-surface text-transparent",
                )}
              >
                {isChecked ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : null}
              </span>
              <span className="text-sm leading-5 font-normal">
                {USER_ROLE_LABELS[role]}
              </span>
            </label>
          )
        })}
      </div>

      {lockedNotice ? (
        <p id={noticeId} className="text-xs leading-4 text-text-secondary">
          {lockedNotice}
        </p>
      ) : null}

      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </fieldset>
  )
}
