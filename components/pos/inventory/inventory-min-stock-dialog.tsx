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
import { Select } from "@/components/ui/select"
import { getErrorMessage } from "@/lib/api/client"
import {
  setMinStock,
  validateMinStock,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { normalizeQuantityString } from "@/lib/decimal"
import { FieldError } from "@/components/pos/shared/field-error"
import { VariantPicker } from "@/components/pos/shared/variant-picker"

const FORM_ID = "inventory-min-stock-form"

type MinStockFormValues = {
  warehouseId: string
  variantId: string
  minStock: string
}

type MinStockFormErrors = Partial<
  Record<keyof MinStockFormValues | "form", string>
>

/** Diálogo para configurar el stock mínimo de una variante en un almacén. */
export function InventoryMinStockDialog({
  open,
  onOpenChange,
  warehouses,
  variants,
  defaultWarehouseId,
  defaultVariantId,
  defaultMinStock,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  warehouses: readonly Warehouse[]
  variants: readonly VariantCatalogEntry[]
  defaultWarehouseId: string
  defaultVariantId: string
  defaultMinStock: string
  onSaved: () => void
}) {
  const initialWarehouseId =
    defaultWarehouseId !== ""
      ? defaultWarehouseId
      : (warehouses.find((item) => item.active)?.id ?? warehouses[0]?.id ?? "")

  const [values, setValues] = useState<MinStockFormValues>({
    warehouseId: initialWarehouseId,
    variantId: defaultVariantId,
    minStock: defaultMinStock,
  })
  const [errors, setErrors] = useState<MinStockFormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  const isLockedTarget = defaultWarehouseId !== "" && defaultVariantId !== ""
  const isDirty =
    values.warehouseId !== initialWarehouseId ||
    values.variantId !== defaultVariantId ||
    values.minStock.trim() !== defaultMinStock.trim()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const nextErrors: MinStockFormErrors = {}
    if (values.warehouseId.trim() === "") {
      nextErrors.warehouseId = "Selecciona un almacén."
    }
    if (values.variantId.trim() === "") {
      nextErrors.variantId = "Selecciona una variante."
    }
    const minStockError = validateMinStock(values.minStock)
    if (minStockError !== null) {
      nextErrors.minStock = minStockError
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSubmitting(true)
    setErrors({})

    try {
      await setMinStock({
        warehouseId: values.warehouseId,
        variantId: values.variantId,
        minStock: normalizeQuantityString(values.minStock),
      })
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
          <DialogTitle>Configurar stock mínimo</DialogTitle>
          <DialogDescription>
            Define el umbral de reposición para esta variante en el almacén. No
            modifica las existencias ni registra movimientos en el kardex.
          </DialogDescription>
        </DialogHeader>

        <form
          id={FORM_ID}
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="min-stock-warehouse">Almacén</Label>
            <Select
              id="min-stock-warehouse"
              value={values.warehouseId}
              disabled={submitting || isLockedTarget}
              aria-invalid={errors.warehouseId !== undefined}
              onChange={(event) => {
                setValues((current) => ({
                  ...current,
                  warehouseId: event.target.value,
                }))
                if (errors.warehouseId) {
                  setErrors((current) => ({
                    ...current,
                    warehouseId: undefined,
                  }))
                }
              }}
            >
              <option value="">Selecciona un almacén</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} ({warehouse.code})
                  {warehouse.active ? "" : " · Inactivo"}
                </option>
              ))}
            </Select>
            {errors.warehouseId ? (
              <FieldError>{errors.warehouseId}</FieldError>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="min-stock-variant">Variante</Label>
            <VariantPicker
              id="min-stock-variant"
              entries={variants}
              value={values.variantId}
              disabled={submitting || isLockedTarget}
              invalid={errors.variantId !== undefined}
              onChange={(nextVariantId) => {
                setValues((current) => ({
                  ...current,
                  variantId: nextVariantId,
                }))
                if (errors.variantId) {
                  setErrors((current) => ({
                    ...current,
                    variantId: undefined,
                  }))
                }
              }}
            />
            {errors.variantId ? (
              <FieldError>{errors.variantId}</FieldError>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="min-stock-value">Stock mínimo</Label>
            <Input
              id="min-stock-value"
              inputMode="decimal"
              value={values.minStock}
              placeholder="Ej. 5 o 10.500"
              aria-invalid={errors.minStock !== undefined}
              disabled={submitting}
              className="tabular-nums"
              onChange={(event) => {
                setValues((current) => ({
                  ...current,
                  minStock: event.target.value,
                }))
                if (errors.minStock) {
                  setErrors((current) => ({
                    ...current,
                    minStock: undefined,
                  }))
                }
              }}
            />
            {errors.minStock ? (
              <FieldError>{errors.minStock}</FieldError>
            ) : (
              <p className="text-xs leading-4 text-text-secondary">
                Usa 0 para desactivar la alerta de stock bajo (las existencias
                en 0 o negativas seguirán alertando).
              </p>
            )}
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
            Guardar mínimo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
