"use client"

import { useCallback, useMemo, useState, type FormEvent } from "react"
import { Loader2, Undo2 } from "lucide-react"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useAsyncResource } from "@/hooks/use-async-resource"
import { getErrorMessage } from "@/lib/api/client"
import {
  shortId,
  validateStockQuantity,
  type VariantCatalogEntry,
} from "@/lib/api/inventory"
import {
  createSaleReturn,
  listSaleReturns,
  type PaymentMethod,
  type SaleDto,
} from "@/lib/api/sales"
import {
  addDecimals,
  compareDecimals,
  normalizeQuantityString,
  subtractDecimals,
} from "@/lib/decimal"
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format"
import { FieldError } from "@/components/pos/shared/field-error"

const FORM_ID = "sale-return-form"

/** Diálogo para registrar una devolución parcial o total sobre una venta. */
export function SaleReturnDialog({
  open,
  onOpenChange,
  sale,
  variantMap,
  onReturned,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sale: SaleDto
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  onReturned: () => void
}) {
  const [reload, setReload] = useState(0)
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>("cash")
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const fetchReturns = useCallback(
    (signal: AbortSignal) =>
      open ? listSaleReturns(sale.id, signal) : Promise.resolve([]),
    [open, sale.id],
  )
  const previousReturns = useAsyncResource(
    `sale-returns|${sale.id}|${open}|${reload}`,
    fetchReturns,
  )

  const returnedByLine = useMemo(() => {
    const map = new Map<string, string>()
    if (previousReturns.status !== "ready") return map
    for (const ret of previousReturns.data) {
      for (const line of ret.lines) {
        const current = map.get(line.saleLineId) ?? "0.000"
        map.set(line.saleLineId, addDecimals(current, line.quantity, 3))
      }
    }
    return map
  }, [previousReturns])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedReason = reason.trim()
    if (trimmedReason === "") {
      setError("Indica el motivo de la devolución.")
      return
    }

    const linesToReturn: Array<{ saleLineId: string; quantity: string }> = []
    for (const line of sale.lines) {
      const raw = (quantities[line.id] ?? "").trim()
      if (raw === "" || raw === "0" || raw === "0.000") continue

      const qtyErr = validateStockQuantity(raw, "in")
      if (qtyErr) {
        setError(qtyErr)
        return
      }
      const normalized = normalizeQuantityString(raw)
      const prev = returnedByLine.get(line.id) ?? "0.000"
      const remaining = subtractDecimals(line.quantity, prev, 3)
      if (compareDecimals(normalized, remaining) > 0) {
        setError("La cantidad a devolver no puede superar el saldo devolvible.")
        return
      }
      linesToReturn.push({ saleLineId: line.id, quantity: normalized })
    }

    if (linesToReturn.length === 0) {
      setError("Captura al menos una cantidad mayor que cero para devolver.")
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await createSaleReturn(sale.id, {
        refundMethod,
        reason: trimmedReason,
        lines: linesToReturn,
      })
      setQuantities({})
      setReason("")
      setReload((c) => c + 1)
      onReturned()
      onOpenChange(false)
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
          <DialogTitle>Devolución parcial o total</DialogTitle>
          <DialogDescription>
            Folio <span className="font-mono">{shortId(sale.id)}</span> · Las
            unidades devueltas reingresan al inventario y el reembolso se
            registra según el método elegido.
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
          <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto / Variante</TableHead>
                  <TableHead className="text-right">Comprado</TableHead>
                  <TableHead className="text-right">Disponible</TableHead>
                  <TableHead className="text-right">Devolver</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sale.lines.map((line) => {
                  const variant = variantMap.get(line.variantId)
                  const prev = returnedByLine.get(line.id) ?? "0.000"
                  const remaining = subtractDecimals(line.quantity, prev, 3)
                  const canReturnLine = compareDecimals(remaining, "0") > 0

                  return (
                    <TableRow key={line.id}>
                      <TableCell className="text-sm">
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">
                            {variant?.productName ?? "Variante sin detalle"}
                          </span>
                          <span className="text-xs leading-4 text-text-secondary">
                            <span className="font-mono">
                              {variant?.variantSku ?? shortId(line.variantId)}
                            </span>
                            {variant ? ` · ${variant.variantName}` : ""}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="amount text-sm text-text-secondary">
                        {formatQuantity(line.quantity, 3)}
                      </TableCell>
                      <TableCell className="amount text-sm font-semibold text-foreground">
                        {formatQuantity(remaining, 3)}
                      </TableCell>
                      <TableCell className="amount text-sm">
                        <Input
                          aria-label={`Cantidad a devolver de ${variant?.variantSku ?? shortId(line.variantId)}`}
                          inputMode="decimal"
                          placeholder="0"
                          value={quantities[line.id] ?? ""}
                          disabled={submitting || !canReturnLine}
                          className="ml-auto w-24 text-right tabular-nums"
                          onChange={(e) => {
                            setQuantities((current) => ({
                              ...current,
                              [line.id]: e.target.value,
                            }))
                            if (error) setError(null)
                          }}
                        />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="return-refund-method">Método de reembolso</Label>
              <Select
                id="return-refund-method"
                value={refundMethod}
                disabled={submitting}
                onChange={(e) =>
                  setRefundMethod(e.target.value as PaymentMethod)
                }
              >
                <option value="cash">Efectivo (sale de caja)</option>
                <option value="card">Tarjeta</option>
                <option value="transfer">Transferencia</option>
                {sale.customerId ? (
                  <option value="credit">Abono a crédito del cliente</option>
                ) : null}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="return-reason">Motivo</Label>
              <Textarea
                id="return-reason"
                rows={2}
                maxLength={500}
                value={reason}
                disabled={submitting}
                placeholder="Producto defectuoso, cambio de talla, etc."
                onChange={(e) => {
                  setReason(e.target.value)
                  if (error) setError(null)
                }}
              />
            </div>
          </div>

          {previousReturns.status === "ready" &&
          previousReturns.data.length > 0 ? (
            <div className="rounded-lg border border-border bg-surface-muted p-3 text-xs text-text-secondary">
              <p className="mb-1 font-semibold text-foreground">
                Devoluciones previas ({previousReturns.data.length}):
              </p>
              <ul className="flex flex-col gap-1">
                {previousReturns.data.map((ret) => (
                  <li key={ret.id} className="tabular-nums">
                    {formatDateTime(ret.createdAt)} ·{" "}
                    <strong>{formatMoney(ret.total)}</strong> · {ret.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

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
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Undo2 className="size-5" aria-hidden="true" />
            )}
            Registrar devolución
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
