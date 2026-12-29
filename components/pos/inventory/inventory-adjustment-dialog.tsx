"use client"

import { useState, type FormEvent } from "react"
import { ArrowDownLeft, ArrowUpRight, Loader2, SlidersHorizontal } from "lucide-react"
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
import { Textarea } from "@/components/ui/textarea"
import { getErrorMessage } from "@/lib/api/client"
import {
  registerAdjustment,
  validateStockQuantity,
  type CreateAdjustmentInput,
  type StockMovementType,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { normalizeDecimalString, validateDecimal } from "@/lib/decimal"
import { cn } from "@/lib/utils"
import { FieldError } from "@/components/pos/shared/field-error"
import { VariantPicker } from "@/components/pos/shared/variant-picker"

const FORM_ID = "inventory-adjustment-form"
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type AdjustmentFormValues = {
  warehouseId: string
  variantId: string
  type: StockMovementType
  quantity: string
  unitCost: string
  reason: string
  referenceType: string
  referenceId: string
  lotNumber: string
  expiresAt: string
  serialNumbersText: string
}

type AdjustmentFormErrors = Partial<
  Record<keyof AdjustmentFormValues | "form", string>
>

const MOVEMENT_TYPE_OPTIONS: ReadonlyArray<{
  value: StockMovementType
  label: string
  hint: string
  icon: typeof ArrowDownLeft
}> = [
  {
    value: "in",
    label: "Entrada",
    hint: "Cantidad positiva (hasta 9 enteros y 3 decimales).",
    icon: ArrowDownLeft,
  },
  {
    value: "out",
    label: "Salida",
    hint: "Cantidad positiva; se descontará del saldo actual.",
    icon: ArrowUpRight,
  },
  {
    value: "adjustment",
    label: "Ajuste",
    hint: "Cantidad con signo distinta de cero (por ejemplo, 5 o -2.500).",
    icon: SlidersHorizontal,
  },
]

function validateForm(values: AdjustmentFormValues): AdjustmentFormErrors {
  const errors: AdjustmentFormErrors = {}

  if (values.warehouseId.trim() === "") {
    errors.warehouseId = "Selecciona un almacén."
  }

  if (values.variantId.trim() === "") {
    errors.variantId = "Selecciona una variante."
  }

  const quantityError = validateStockQuantity(values.quantity, values.type)
  if (quantityError !== null) {
    errors.quantity = quantityError
  }

  if (values.unitCost.trim() !== "") {
    const unitCostError = validateDecimal(values.unitCost, "amount")
    if (unitCostError !== null) {
      errors.unitCost = unitCostError
    }
  }

  const reason = values.reason.trim()
  if (reason === "") {
    errors.reason = "Introduce el motivo del movimiento."
  } else if (reason.length > 500) {
    errors.reason = "El motivo admite como máximo 500 caracteres."
  }

  const referenceType = values.referenceType.trim()
  if (referenceType.length > 60) {
    errors.referenceType =
      "El tipo de referencia admite como máximo 60 caracteres."
  }

  const referenceId = values.referenceId.trim()
  if (referenceId !== "" && !UUID_PATTERN.test(referenceId)) {
    errors.referenceId = "El ID de referencia debe ser un UUID válido."
  }

  return errors
}

function toInput(values: AdjustmentFormValues): CreateAdjustmentInput {
  const input: CreateAdjustmentInput = {
    warehouseId: values.warehouseId,
    variantId: values.variantId,
    type: values.type,
    quantity: values.quantity.trim(),
    reason: values.reason.trim(),
  }

  if (values.unitCost.trim() !== "") {
    input.unitCost = normalizeDecimalString(values.unitCost)
  }
  if (values.referenceType.trim() !== "") {
    input.referenceType = values.referenceType.trim()
  }
  if (values.referenceId.trim() !== "") {
    input.referenceId = values.referenceId.trim()
  }
  if (values.lotNumber.trim() !== "") {
    input.lotNumber = values.lotNumber.trim()
  }
  if (values.expiresAt.trim() !== "") {
    input.expiresAt = `${values.expiresAt.trim()}T00:00:00.000Z`
  }
  const serials = values.serialNumbersText
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
  if (serials.length > 0) {
    input.serialNumbers = serials
  }

  return input
}

/**
 * Diálogo para registrar entradas, salidas y ajustes manuales en el Kardex
 * (`POST /inventory/adjustments`). Solo disponible para `admin` y `supervisor`.
 */
export function InventoryAdjustmentDialog({
  open,
  onOpenChange,
  warehouses,
  variants,
  defaultWarehouseId = "",
  defaultVariantId = "",
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  warehouses: readonly Warehouse[]
  variants: readonly VariantCatalogEntry[]
  defaultWarehouseId?: string
  defaultVariantId?: string
  onSaved: () => void
}) {
  const initialWarehouseId =
    defaultWarehouseId !== ""
      ? defaultWarehouseId
      : (warehouses.find((warehouse) => warehouse.active)?.id ??
        warehouses[0]?.id ??
        "")

  const [values, setValues] = useState<AdjustmentFormValues>({
    warehouseId: initialWarehouseId,
    variantId: defaultVariantId,
    type: "adjustment",
    quantity: "",
    unitCost: "",
    reason: "",
    referenceType: "",
    referenceId: "",
    lotNumber: "",
    expiresAt: "",
    serialNumbersText: "",
  })
  const [errors, setErrors] = useState<AdjustmentFormErrors>({})
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  const selectedVariant =
    variants.find((entry) => entry.variantId === values.variantId) ?? null
  const activeTypeOption =
    MOVEMENT_TYPE_OPTIONS.find((option) => option.value === values.type) ??
    MOVEMENT_TYPE_OPTIONS[2]

  function updateField<K extends keyof AdjustmentFormValues>(
    field: K,
    nextValue: AdjustmentFormValues[K],
  ) {
    setDirty(true)
    setValues((current) => ({ ...current, [field]: nextValue }))
    setErrors((current) => {
      if (current[field] === undefined && current.form === undefined) {
        return current
      }
      return { ...current, [field]: undefined, form: undefined }
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const nextErrors = validateForm(values)
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSaving(true)
    setErrors({})

    try {
      await registerAdjustment(toInput(values))
      onOpenChange(false)
      onSaved()
    } catch (error) {
      setErrors({ form: getErrorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!saving) {
          onOpenChange(nextOpen)
        }
      }}
      disablePointerDismissal={dirty || saving}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Registrar ajuste de inventario</DialogTitle>
          <DialogDescription>
            El movimiento se añade al Kardex de forma inmutable y actualiza el
            saldo del almacén en la misma transacción.
          </DialogDescription>
        </DialogHeader>

        <form
          id={FORM_ID}
          noValidate
          onSubmit={(event) => {
            void handleSubmit(event)
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2">
            <span className="text-sm leading-5 font-semibold text-foreground">
              Tipo de movimiento
            </span>
            <div
              role="radiogroup"
              aria-label="Tipo de movimiento"
              className="grid grid-cols-3 gap-2 rounded-md bg-surface-muted p-1"
            >
              {MOVEMENT_TYPE_OPTIONS.map((option) => {
                const Icon = option.icon
                const isSelected = values.type === option.value

                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={saving}
                    onClick={() => updateField("type", option.value)}
                    className={cn(
                      "flex h-11 items-center justify-center gap-2 rounded-sm px-3 text-sm leading-5 font-semibold transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
                      isSelected
                        ? "bg-surface text-primary shadow-sm"
                        : "text-text-secondary hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{option.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="adj-warehouse">Almacén</Label>
              <Select
                id="adj-warehouse"
                value={values.warehouseId}
                disabled={saving}
                aria-invalid={errors.warehouseId !== undefined || undefined}
                aria-describedby={
                  errors.warehouseId !== undefined
                    ? "adj-warehouse-error"
                    : undefined
                }
                onChange={(event) =>
                  updateField("warehouseId", event.target.value)
                }
              >
                <option value="">Selecciona un almacén</option>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name} ({warehouse.code})
                    {warehouse.active ? "" : " · Inactivo"}
                  </option>
                ))}
              </Select>
              {errors.warehouseId !== undefined ? (
                <FieldError id="adj-warehouse-error">
                  {errors.warehouseId}
                </FieldError>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="adj-quantity">Cantidad</Label>
              <Input
                id="adj-quantity"
                type="text"
                inputMode={values.type === "adjustment" ? "text" : "decimal"}
                placeholder={values.type === "adjustment" ? "Ej. -2.500" : "Ej. 10"}
                value={values.quantity}
                disabled={saving}
                className="font-mono tabular-nums"
                aria-invalid={errors.quantity !== undefined || undefined}
                aria-describedby={
                  errors.quantity !== undefined
                    ? "adj-quantity-error"
                    : "adj-quantity-help"
                }
                onChange={(event) => updateField("quantity", event.target.value)}
              />
              {errors.quantity !== undefined ? (
                <FieldError id="adj-quantity-error">
                  {errors.quantity}
                </FieldError>
              ) : (
                <p
                  id="adj-quantity-help"
                  className="text-xs leading-4 text-text-secondary"
                >
                  {activeTypeOption.hint}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="adj-variant">Variante</Label>
            <VariantPicker
              id="adj-variant"
              value={values.variantId}
              onChange={(nextVariantId) =>
                updateField("variantId", nextVariantId)
              }
              entries={variants}
              disabled={saving}
              invalid={errors.variantId !== undefined}
              describedBy={
                errors.variantId !== undefined ? "adj-variant-error" : undefined
              }
            />
            {errors.variantId !== undefined ? (
              <FieldError id="adj-variant-error">{errors.variantId}</FieldError>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="adj-unit-cost">Costo unitario (opcional)</Label>
              <Input
                id="adj-unit-cost"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={values.unitCost}
                disabled={saving}
                className="font-mono tabular-nums"
                aria-invalid={errors.unitCost !== undefined || undefined}
                aria-describedby={
                  errors.unitCost !== undefined
                    ? "adj-unit-cost-error"
                    : "adj-unit-cost-help"
                }
                onChange={(event) => updateField("unitCost", event.target.value)}
              />
              {errors.unitCost !== undefined ? (
                <FieldError id="adj-unit-cost-error">
                  {errors.unitCost}
                </FieldError>
              ) : (
                <p
                  id="adj-unit-cost-help"
                  className="text-xs leading-4 text-text-secondary"
                >
                  Hasta 10 enteros y 2 decimales.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="adj-reference-type">
                Tipo de referencia (opcional)
              </Label>
              <Input
                id="adj-reference-type"
                type="text"
                placeholder="manual_adjustment"
                maxLength={60}
                value={values.referenceType}
                disabled={saving}
                aria-invalid={errors.referenceType !== undefined || undefined}
                aria-describedby={
                  errors.referenceType !== undefined
                    ? "adj-reference-type-error"
                    : undefined
                }
                onChange={(event) =>
                  updateField("referenceType", event.target.value)
                }
              />
              {errors.referenceType !== undefined ? (
                <FieldError id="adj-reference-type-error">
                  {errors.referenceType}
                </FieldError>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="adj-reference-id">
              ID de referencia (opcional)
            </Label>
            <Input
              id="adj-reference-id"
              type="text"
              placeholder="UUID de documento relacionado"
              value={values.referenceId}
              disabled={saving}
              className="font-mono text-sm"
              aria-invalid={errors.referenceId !== undefined || undefined}
              aria-describedby={
                errors.referenceId !== undefined
                  ? "adj-reference-id-error"
                  : undefined
              }
              onChange={(event) =>
                updateField("referenceId", event.target.value)
              }
            />
            {errors.referenceId !== undefined ? (
              <FieldError id="adj-reference-id-error">
                {errors.referenceId}
              </FieldError>
            ) : null}
          </div>

          {selectedVariant?.trackLots ? (
            <div className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-surface-muted p-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="adj-lot-number">Número de lote</Label>
                <Input
                  id="adj-lot-number"
                  type="text"
                  maxLength={80}
                  placeholder="Ej. LOTE-2026-01"
                  value={values.lotNumber}
                  disabled={saving}
                  className="font-mono"
                  onChange={(event) =>
                    updateField("lotNumber", event.target.value)
                  }
                />
                <p className="text-xs leading-4 text-text-secondary">
                  Obligatorio en entradas. En salidas vacío aplica FEFO
                  automático.
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="adj-expires-at">
                  Fecha de vencimiento (opcional)
                </Label>
                <Input
                  id="adj-expires-at"
                  type="date"
                  value={values.expiresAt}
                  disabled={saving}
                  onChange={(event) =>
                    updateField("expiresAt", event.target.value)
                  }
                />
              </div>
            </div>
          ) : null}

          {selectedVariant?.trackSerials ? (
            <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface-muted p-3">
              <Label htmlFor="adj-serials">
                Números de serie (uno por línea o separados por coma)
              </Label>
              <Textarea
                id="adj-serials"
                rows={3}
                placeholder="SN-0001&#10;SN-0002"
                value={values.serialNumbersText}
                disabled={saving}
                className="font-mono text-sm"
                onChange={(event) =>
                  updateField("serialNumbersText", event.target.value)
                }
              />
              <p className="text-xs leading-4 text-text-secondary">
                Obligatorio en entradas (debe coincidir con la cantidad entera).
              </p>
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="adj-reason">Motivo</Label>
            <Textarea
              id="adj-reason"
              placeholder="Describe el motivo del ajuste o movimiento"
              maxLength={500}
              value={values.reason}
              disabled={saving}
              aria-invalid={errors.reason !== undefined || undefined}
              aria-describedby={
                errors.reason !== undefined
                  ? "adj-reason-error"
                  : "adj-reason-help"
              }
              onChange={(event) => updateField("reason", event.target.value)}
            />
            {errors.reason !== undefined ? (
              <FieldError id="adj-reason-error">{errors.reason}</FieldError>
            ) : (
              <p
                id="adj-reason-help"
                className="text-xs leading-4 text-text-secondary tabular-nums"
              >
                {values.reason.trim().length}/500 caracteres
              </p>
            )}
          </div>

          {errors.form !== undefined ? (
            <FieldError>{errors.form}</FieldError>
          ) : null}
        </form>

        <DialogFooter>
          <DialogClose disabled={saving}>Cancelar</DialogClose>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            size="lg"
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Registrar ajuste
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
