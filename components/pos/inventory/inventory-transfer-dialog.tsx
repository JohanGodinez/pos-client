"use client"

import { useMemo, useState, type FormEvent } from "react"
import { ArrowRight, Loader2, Plus, Trash2 } from "lucide-react"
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
  createTransfer,
  validateStockQuantity,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { normalizeQuantityString } from "@/lib/decimal"
import { FieldError } from "@/components/pos/shared/field-error"
import { VariantPicker } from "@/components/pos/shared/variant-picker"

const FORM_ID = "inventory-transfer-form"

interface DraftLine {
  key: number
  variantId: string
  quantity: string
}

interface TransferFormErrors {
  fromWarehouseId?: string
  toWarehouseId?: string
  notes?: string
  lines?: string
  lineErrors?: Record<number, { variantId?: string; quantity?: string }>
  form?: string
}

/** Diálogo para crear y despachar una transferencia entre dos almacenes activos. */
export function InventoryTransferDialog({
  open,
  onOpenChange,
  warehouses,
  variants,
  defaultFromWarehouseId,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  warehouses: readonly Warehouse[]
  variants: readonly VariantCatalogEntry[]
  defaultFromWarehouseId: string
  onSaved: () => void
}) {
  const activeWarehouses = useMemo(
    () => warehouses.filter((item) => item.active),
    [warehouses],
  )

  const initialFrom =
    defaultFromWarehouseId !== "" &&
    activeWarehouses.some((item) => item.id === defaultFromWarehouseId)
      ? defaultFromWarehouseId
      : (activeWarehouses[0]?.id ?? "")
  const initialTo =
    activeWarehouses.find((item) => item.id !== initialFrom)?.id ?? ""

  const [fromWarehouseId, setFromWarehouseId] = useState(initialFrom)
  const [toWarehouseId, setToWarehouseId] = useState(initialTo)
  const [notes, setNotes] = useState("")
  const [lines, setLines] = useState<DraftLine[]>([
    { key: 1, variantId: "", quantity: "1" },
  ])
  const [nextLineKey, setNextLineKey] = useState(2)
  const [errors, setErrors] = useState<TransferFormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  const isDirty =
    notes.trim() !== "" ||
    lines.length > 1 ||
    lines.some((line) => line.variantId !== "" || line.quantity !== "1")

  function addLine() {
    setLines((current) => [
      ...current,
      { key: nextLineKey, variantId: "", quantity: "1" },
    ])
    setNextLineKey((current) => current + 1)
  }

  function removeLine(key: number) {
    setLines((current) => current.filter((line) => line.key !== key))
    setErrors((current) => {
      if (!current.lineErrors) return current
      const nextLineErrors = { ...current.lineErrors }
      delete nextLineErrors[key]
      return { ...current, lineErrors: nextLineErrors }
    })
  }

  function updateLine(
    key: number,
    patch: Partial<Pick<DraftLine, "variantId" | "quantity">>,
  ) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    )
    setErrors((current) => {
      if (!current.lineErrors?.[key]) return current
      const nextLineErrors = { ...current.lineErrors }
      nextLineErrors[key] = {
        ...nextLineErrors[key],
        ...(patch.variantId !== undefined ? { variantId: undefined } : {}),
        ...(patch.quantity !== undefined ? { quantity: undefined } : {}),
      }
      return { ...current, lineErrors: nextLineErrors, lines: undefined }
    })
  }

  function validate(): TransferFormErrors {
    const next: TransferFormErrors = {}
    if (fromWarehouseId === "") {
      next.fromWarehouseId = "Selecciona el almacén origen."
    }
    if (toWarehouseId === "") {
      next.toWarehouseId = "Selecciona el almacén destino."
    } else if (toWarehouseId === fromWarehouseId) {
      next.toWarehouseId = "El almacén destino debe ser distinto al origen."
    }
    if (notes.trim().length > 500) {
      next.notes = "Las notas admiten como máximo 500 caracteres."
    }
    if (lines.length === 0) {
      next.lines = "Agrega al menos una variante."
    }

    const lineErrors: Record<number, { variantId?: string; quantity?: string }> =
      {}
    const seen = new Set<string>()
    for (const line of lines) {
      const entryError: { variantId?: string; quantity?: string } = {}
      if (line.variantId === "") {
        entryError.variantId = "Selecciona una variante."
      } else if (seen.has(line.variantId)) {
        entryError.variantId = "Esta variante ya está en la transferencia."
      } else {
        seen.add(line.variantId)
      }

      const qtyError = validateStockQuantity(line.quantity, "out")
      if (qtyError !== null) {
        entryError.quantity = qtyError
      }

      if (entryError.variantId || entryError.quantity) {
        lineErrors[line.key] = entryError
      }
    }

    if (Object.keys(lineErrors).length > 0) {
      next.lineErrors = lineErrors
    }

    return next
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationErrors = validate()
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      return
    }

    setSubmitting(true)
    setErrors({})

    try {
      await createTransfer({
        fromWarehouseId,
        toWarehouseId,
        notes: notes.trim() !== "" ? notes.trim() : undefined,
        lines: lines.map((line) => ({
          variantId: line.variantId,
          quantity: normalizeQuantityString(line.quantity),
        })),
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
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Nueva transferencia entre almacenes</DialogTitle>
          <DialogDescription>
            Al despachar, las existencias se descuentan del almacén origen y
            quedan en tránsito hasta confirmar su recepción en destino.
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
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-[1fr_auto_1fr]">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="transfer-from-warehouse">Almacén origen</Label>
              <Select
                id="transfer-from-warehouse"
                value={fromWarehouseId}
                disabled={submitting}
                aria-invalid={errors.fromWarehouseId !== undefined}
                onChange={(event) => {
                  const nextFrom = event.target.value
                  setFromWarehouseId(nextFrom)
                  if (nextFrom === toWarehouseId) {
                    const fallback =
                      activeWarehouses.find((item) => item.id !== nextFrom)
                        ?.id ?? ""
                    setToWarehouseId(fallback)
                  }
                  if (errors.fromWarehouseId) {
                    setErrors((current) => ({
                      ...current,
                      fromWarehouseId: undefined,
                    }))
                  }
                }}
              >
                <option value="">Selecciona origen</option>
                {activeWarehouses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.code})
                  </option>
                ))}
              </Select>
              {errors.fromWarehouseId ? (
                <FieldError>{errors.fromWarehouseId}</FieldError>
              ) : null}
            </div>

            <div className="hidden items-center justify-center pt-9 text-text-muted sm:flex">
              <ArrowRight className="size-5" aria-hidden="true" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="transfer-to-warehouse">Almacén destino</Label>
              <Select
                id="transfer-to-warehouse"
                value={toWarehouseId}
                disabled={submitting}
                aria-invalid={errors.toWarehouseId !== undefined}
                onChange={(event) => {
                  setToWarehouseId(event.target.value)
                  if (errors.toWarehouseId) {
                    setErrors((current) => ({
                      ...current,
                      toWarehouseId: undefined,
                    }))
                  }
                }}
              >
                <option value="">Selecciona destino</option>
                {activeWarehouses
                  .filter((item) => item.id !== fromWarehouseId)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.code})
                    </option>
                  ))}
              </Select>
              {errors.toWarehouseId ? (
                <FieldError>{errors.toWarehouseId}</FieldError>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm leading-5 font-semibold text-foreground">
                Artículos a transferir
              </span>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={submitting}
                onClick={addLine}
              >
                <Plus className="size-5" aria-hidden="true" />
                Agregar línea
              </Button>
            </div>

            <div className="flex flex-col gap-3">
              {lines.map((line, index) => {
                const lineError = errors.lineErrors?.[line.key]
                return (
                  <div
                    key={line.key}
                    className="grid grid-cols-1 items-start gap-3 rounded-lg border border-border bg-surface p-3 sm:grid-cols-[1fr_140px_auto]"
                  >
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`transfer-variant-${line.key}`}>
                        Variante #{index + 1}
                      </Label>
                      <VariantPicker
                        id={`transfer-variant-${line.key}`}
                        entries={variants}
                        value={line.variantId}
                        disabled={submitting}
                        invalid={lineError?.variantId !== undefined}
                        onChange={(nextVariantId) =>
                          updateLine(line.key, { variantId: nextVariantId })
                        }
                      />
                      {lineError?.variantId ? (
                        <FieldError>{lineError.variantId}</FieldError>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`transfer-qty-${line.key}`}>
                        Cantidad
                      </Label>
                      <Input
                        id={`transfer-qty-${line.key}`}
                        inputMode="decimal"
                        value={line.quantity}
                        disabled={submitting}
                        aria-invalid={lineError?.quantity !== undefined}
                        className="tabular-nums"
                        onChange={(event) =>
                          updateLine(line.key, { quantity: event.target.value })
                        }
                      />
                      {lineError?.quantity ? (
                        <FieldError>{lineError.quantity}</FieldError>
                      ) : null}
                    </div>

                    <div className="flex items-end pt-6">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={submitting || lines.length <= 1}
                        aria-label={`Quitar línea ${index + 1}`}
                        onClick={() => removeLine(line.key)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>

            {errors.lines ? <FieldError>{errors.lines}</FieldError> : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="transfer-notes">Notas (opcional)</Label>
            <Textarea
              id="transfer-notes"
              rows={2}
              maxLength={500}
              value={notes}
              disabled={submitting}
              placeholder="Referencia de guía, chofer o motivo del envío"
              aria-invalid={errors.notes !== undefined}
              onChange={(event) => {
                setNotes(event.target.value)
                if (errors.notes) {
                  setErrors((current) => ({ ...current, notes: undefined }))
                }
              }}
            />
            {errors.notes ? <FieldError>{errors.notes}</FieldError> : null}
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
            disabled={submitting || activeWarehouses.length < 2}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Despachar transferencia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
