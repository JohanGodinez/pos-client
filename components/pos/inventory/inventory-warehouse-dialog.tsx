"use client"

import { useState, type FormEvent } from "react"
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
import { Switch } from "@/components/ui/switch"
import { getErrorMessage } from "@/lib/api/client"
import {
  createWarehouse,
  updateWarehouse,
  type Warehouse,
} from "@/lib/api/inventory"
import { FieldError } from "@/components/pos/shared/field-error"

const FORM_ID = "inventory-warehouse-form"

type WarehouseFormValues = {
  code: string
  name: string
  active: boolean
}

type WarehouseFormErrors = Partial<
  Record<keyof WarehouseFormValues | "form", string>
>

function validateForm(values: WarehouseFormValues): WarehouseFormErrors {
  const errors: WarehouseFormErrors = {}
  const code = values.code.trim()
  const name = values.name.trim()

  if (code === "") {
    errors.code = "Introduce el código del almacén."
  } else if (code.length > 32) {
    errors.code = "El código admite como máximo 32 caracteres."
  }

  if (name === "") {
    errors.name = "Introduce el nombre del almacén."
  } else if (name.length > 120) {
    errors.name = "El nombre admite como máximo 120 caracteres."
  }

  return errors
}

/** Diálogo para crear o editar un almacén de inventario. */
export function InventoryWarehouseDialog({
  open,
  onOpenChange,
  warehouse,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  warehouse: Warehouse | null
  onSaved: () => void
}) {
  const isEditing = warehouse !== null
  const [values, setValues] = useState<WarehouseFormValues>({
    code: warehouse?.code ?? "",
    name: warehouse?.name ?? "",
    active: warehouse?.active ?? true,
  })
  const [errors, setErrors] = useState<WarehouseFormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  const isDirty = isEditing
    ? values.code.trim() !== warehouse.code ||
      values.name.trim() !== warehouse.name ||
      values.active !== warehouse.active
    : values.code.trim() !== "" || values.name.trim() !== ""

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationErrors = validateForm(values)
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      return
    }

    setSubmitting(true)
    setErrors({})

    try {
      const code = values.code.trim()
      const name = values.name.trim()

      if (isEditing) {
        await updateWarehouse(warehouse.id, {
          code,
          name,
          active: values.active,
        })
      } else {
        await createWarehouse({
          code,
          name,
          active: values.active,
        })
      }

      onOpenChange(false)
      onSaved()
    } catch (error) {
      setErrors({ form: getErrorMessage(error) })
    } finally {
      setSubmitting(false)
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && submitting) {
      return
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      disablePointerDismissal={isDirty || submitting}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Editar almacén" : "Nuevo almacén"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Actualiza los datos o el estado del almacén seleccionado."
              : "Registra un nuevo almacén o sucursal para controlar sus existencias."}
          </DialogDescription>
        </DialogHeader>

        <form
          id={FORM_ID}
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="warehouse-code">Código</Label>
              <Input
                id="warehouse-code"
                value={values.code}
                maxLength={32}
                placeholder="Ej. BOD-CENTRAL"
                aria-invalid={errors.code !== undefined}
                disabled={submitting}
                className="font-mono"
                onChange={(event) => {
                  const next = event.target.value
                  setValues((current) => ({ ...current, code: next }))
                  if (errors.code) {
                    setErrors((current) => ({ ...current, code: undefined }))
                  }
                }}
              />
              {errors.code ? (
                <FieldError>{errors.code}</FieldError>
              ) : (
                <p className="text-xs leading-4 text-text-secondary">
                  Identificador único corto (máximo 32 caracteres).
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="warehouse-name">Nombre</Label>
              <Input
                id="warehouse-name"
                value={values.name}
                maxLength={120}
                placeholder="Ej. Bodega central"
                aria-invalid={errors.name !== undefined}
                disabled={submitting}
                onChange={(event) => {
                  const next = event.target.value
                  setValues((current) => ({ ...current, name: next }))
                  if (errors.name) {
                    setErrors((current) => ({ ...current, name: undefined }))
                  }
                }}
              />
              {errors.name ? <FieldError>{errors.name}</FieldError> : null}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="warehouse-active"
              checked={values.active}
              disabled={submitting}
              onCheckedChange={(checked) =>
                setValues((current) => ({
                  ...current,
                  active: checked,
                }))
              }
            />
            <Label htmlFor="warehouse-active" className="font-normal">
              Almacén activo para operación y alertas globales
            </Label>
          </div>

          {errors.form ? <FieldError>{errors.form}</FieldError> : null}
        </form>

        <DialogFooter>
          <DialogClose
            render={
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={submitting}
              />
            }
          >
            Cancelar
          </DialogClose>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            size="lg"
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            {isEditing ? "Guardar cambios" : "Crear almacén"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
