"use client"

import { useMemo, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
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
import { Select } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { getErrorMessage } from "@/lib/api/client"
import { FieldError } from "@/components/pos/shared/field-error"

const FORM_ID = "taxonomy-form"

/** Valores del formulario de categoría o marca. */
export interface TaxonomyValues {
  name: string
  code: string
  active: boolean
  /** Solo categorías: categoría padre, o `null` si es raíz. */
  parentId: string | null
}

export interface TaxonomyOption {
  id: string
  name: string
}

type TaxonomyErrors = Partial<Record<"name" | "code", string>>

/**
 * Alta y edición de una categoría o una marca en diálogo.
 *
 * El componente se monta con `key` distinta en cada apertura para arrancar
 * siempre con `initial` y sin errores.
 */
export function TaxonomyDialog<TInput>({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  initial,
  parentOptions,
  toInput,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  /** Verbo explícito del botón principal. */
  submitLabel: string
  initial: TaxonomyValues
  /** Si se pasa, se muestra el selector de categoría padre. */
  parentOptions?: TaxonomyOption[]
  toInput: (values: TaxonomyValues) => TInput
  onSubmit: (input: TInput) => Promise<void>
}) {
  const [values, setValues] = useState<TaxonomyValues>(initial)
  const [errors, setErrors] = useState<TaxonomyErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const isDirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(initial),
    [values, initial],
  )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const nextErrors: TaxonomyErrors = {}
    if (values.name.trim() === "") {
      nextErrors.name = "Introduce el nombre."
    }
    if (values.code.trim() === "") {
      nextErrors.code = "Introduce el código."
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      return
    }

    setIsSaving(true)
    setServerError(null)
    try {
      await onSubmit(toInput({ ...values, name: values.name.trim(), code: values.code.trim() }))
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
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <form
          id={FORM_ID}
          className="flex flex-col gap-4"
          onSubmit={handleSubmit}
          noValidate
        >
          {serverError !== null ? <FieldError>{serverError}</FieldError> : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="taxonomy-name">Nombre</Label>
            <Input
              id="taxonomy-name"
              className="h-11"
              value={values.name}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? "taxonomy-name-error" : undefined}
              onChange={(event) =>
                setValues((current) => ({ ...current, name: event.target.value }))
              }
            />
            {errors.name ? (
              <FieldError id="taxonomy-name-error">{errors.name}</FieldError>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="taxonomy-code">Código</Label>
            <Input
              id="taxonomy-code"
              className="h-11 font-mono"
              value={values.code}
              aria-invalid={errors.code ? true : undefined}
              aria-describedby={errors.code ? "taxonomy-code-error" : undefined}
              onChange={(event) =>
                setValues((current) => ({ ...current, code: event.target.value }))
              }
            />
            {errors.code ? (
              <FieldError id="taxonomy-code-error">{errors.code}</FieldError>
            ) : null}
          </div>

          {parentOptions !== undefined ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="taxonomy-parent">Categoría padre</Label>
              <Select
                id="taxonomy-parent"
                className="h-11"
                value={values.parentId ?? ""}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    parentId: event.target.value === "" ? null : event.target.value,
                  }))
                }
              >
                <option value="">Sin categoría padre</option>
                {parentOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            <Switch
              id="taxonomy-active"
              checked={values.active}
              onCheckedChange={(checked) =>
                setValues((current) => ({ ...current, active: checked }))
              }
            />
            <Label htmlFor="taxonomy-active">Activo</Label>
          </div>
        </form>

        <DialogFooter>
          <DialogClose disabled={isSaving}>Cancelar</DialogClose>
          <Button type="submit" form={FORM_ID} size="lg" disabled={isSaving}>
            {isSaving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
