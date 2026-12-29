"use client"

import { useMemo, useState, type FormEvent } from "react"
import { Loader2, Plus, Trash2 } from "lucide-react"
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
  validateStockQuantity,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { createPurchaseOrder, type Supplier } from "@/lib/api/purchases"
import {
  normalizeDecimalString,
  normalizeQuantityString,
  validateDecimal,
} from "@/lib/decimal"
import { FieldError } from "@/components/pos/shared/field-error"
import { VariantPicker } from "@/components/pos/shared/variant-picker"

const FORM_ID = "purchase-order-form"

interface DraftLine {
  key: number
  variantId: string
  quantity: string
  unitCost: string
  taxRate: string
}

/** Diálogo para crear una orden de compra a un proveedor. */
export function PurchaseOrderDialog({
  open,
  onOpenChange,
  suppliers,
  warehouses,
  variants,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  suppliers: readonly Supplier[]
  warehouses: readonly Warehouse[]
  variants: readonly VariantCatalogEntry[]
  onSaved: () => void
}) {
  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.active),
    [suppliers],
  )
  const activeWarehouses = useMemo(
    () => warehouses.filter((w) => w.active),
    [warehouses],
  )

  const [supplierId, setSupplierId] = useState(activeSuppliers[0]?.id ?? "")
  const [warehouseId, setWarehouseId] = useState(activeWarehouses[0]?.id ?? "")
  const [notes, setNotes] = useState("")
  const [lines, setLines] = useState<DraftLine[]>([
    { key: 1, variantId: "", quantity: "1", unitCost: "0.00", taxRate: "0.00" },
  ])
  const [nextKey, setNextKey] = useState(2)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function addLine() {
    setLines((current) => [
      ...current,
      {
        key: nextKey,
        variantId: "",
        quantity: "1",
        unitCost: "0.00",
        taxRate: "0.00",
      },
    ])
    setNextKey((current) => current + 1)
  }

  function removeLine(key: number) {
    setLines((current) => current.filter((l) => l.key !== key))
  }

  function updateLine(key: number, patch: Partial<DraftLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    )
    if (error) setError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (supplierId === "") {
      setError("Selecciona un proveedor activo.")
      return
    }
    if (warehouseId === "") {
      setError("Selecciona un almacén destino activo.")
      return
    }
    if (lines.length === 0) {
      setError("Agrega al menos una línea a la orden.")
      return
    }

    const seen = new Set<string>()
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]
      if (line.variantId === "") {
        setError(`Selecciona una variante en la línea #${i + 1}.`)
        return
      }
      if (seen.has(line.variantId)) {
        setError("No puedes repetir la misma variante en la orden de compra.")
        return
      }
      seen.add(line.variantId)

      const qtyErr = validateStockQuantity(line.quantity, "in")
      if (qtyErr) {
        setError(`Línea #${i + 1}: ${qtyErr}`)
        return
      }
      const costErr = validateDecimal(line.unitCost, "amount")
      if (costErr || line.unitCost.trim() === "") {
        setError(`Línea #${i + 1}: ${costErr ?? "Introduce el costo unitario."}`)
        return
      }
      const taxErr = validateDecimal(line.taxRate, "taxRate")
      if (taxErr) {
        setError(`Línea #${i + 1}: ${taxErr}`)
        return
      }
    }

    setSubmitting(true)
    setError(null)
    try {
      await createPurchaseOrder({
        supplierId,
        warehouseId,
        notes: notes.trim() !== "" ? notes.trim() : undefined,
        lines: lines.map((line) => ({
          variantId: line.variantId,
          quantity: normalizeQuantityString(line.quantity),
          unitCost: normalizeDecimalString(line.unitCost),
          taxRate: normalizeDecimalString(line.taxRate),
        })),
      })
      onOpenChange(false)
      onSaved()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen)
      }}
      disablePointerDismissal={submitting}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Nueva orden de compra</DialogTitle>
          <DialogDescription>
            Las existencias y el costo promedio se actualizarán cuando recibas
            la mercancía en el almacén.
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="po-supplier">Proveedor</Label>
              <Select
                id="po-supplier"
                value={supplierId}
                disabled={submitting}
                onChange={(e) => setSupplierId(e.target.value)}
              >
                <option value="">Selecciona proveedor</option>
                {activeSuppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name} ({sup.code})
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="po-warehouse">Almacén de recepción</Label>
              <Select
                id="po-warehouse"
                value={warehouseId}
                disabled={submitting}
                onChange={(e) => setWarehouseId(e.target.value)}
              >
                <option value="">Selecciona almacén</option>
                {activeWarehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.code})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground">
                Artículos solicitados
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
              {lines.map((line, index) => (
                <div
                  key={line.key}
                  className="grid grid-cols-1 items-end gap-3 rounded-lg border border-border bg-surface p-3 sm:grid-cols-[1fr_100px_110px_90px_auto]"
                >
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`po-variant-${line.key}`}>
                      Variante #{index + 1}
                    </Label>
                    <VariantPicker
                      id={`po-variant-${line.key}`}
                      entries={variants}
                      value={line.variantId}
                      disabled={submitting}
                      onChange={(nextVariantId) => {
                        const found = variants.find(
                          (v) => v.variantId === nextVariantId,
                        )
                        updateLine(line.key, {
                          variantId: nextVariantId,
                          ...(found ? { unitCost: found.cost } : {}),
                        })
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`po-qty-${line.key}`}>Cantidad</Label>
                    <Input
                      id={`po-qty-${line.key}`}
                      inputMode="decimal"
                      value={line.quantity}
                      disabled={submitting}
                      className="tabular-nums"
                      onChange={(e) =>
                        updateLine(line.key, { quantity: e.target.value })
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`po-cost-${line.key}`}>Costo unit.</Label>
                    <Input
                      id={`po-cost-${line.key}`}
                      inputMode="decimal"
                      value={line.unitCost}
                      disabled={submitting}
                      className="tabular-nums"
                      onChange={(e) =>
                        updateLine(line.key, { unitCost: e.target.value })
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`po-tax-${line.key}`}>Imp. %</Label>
                    <Input
                      id={`po-tax-${line.key}`}
                      inputMode="decimal"
                      value={line.taxRate}
                      disabled={submitting}
                      className="tabular-nums"
                      onChange={(e) =>
                        updateLine(line.key, { taxRate: e.target.value })
                      }
                    />
                  </div>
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
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="po-notes">Notas (opcional)</Label>
            <Textarea
              id="po-notes"
              rows={2}
              maxLength={500}
              value={notes}
              disabled={submitting}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {error ? <FieldError>{error}</FieldError> : null}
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
            disabled={
              submitting ||
              activeSuppliers.length === 0 ||
              activeWarehouses.length === 0
            }
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Crear orden
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
