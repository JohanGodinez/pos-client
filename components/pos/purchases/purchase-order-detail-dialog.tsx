"use client"

import { useState } from "react"
import { Ban, CheckCircle2, Loader2, PackageCheck, Truck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { getErrorMessage } from "@/lib/api/client"
import {
  shortId,
  validateStockQuantity,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import {
  cancelPurchaseOrder,
  receivePurchaseOrder,
  type PurchaseOrder,
  type Supplier,
} from "@/lib/api/purchases"
import {
  compareDecimals,
  normalizeQuantityString,
} from "@/lib/decimal"
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format"
import { FieldError } from "@/components/pos/shared/field-error"

/** Diálogo de detalle, recepción parcial/total y cancelación de una orden de compra. */
export function PurchaseOrderDetailDialog({
  open,
  onOpenChange,
  order,
  supplierMap,
  warehouseMap,
  variantMap,
  canWrite,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: PurchaseOrder | null
  supplierMap: ReadonlyMap<string, Supplier>
  warehouseMap: ReadonlyMap<string, Warehouse>
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  canWrite: boolean
  onUpdated: () => void
}) {
  const [receiveDraft, setReceiveDraft] = useState<Record<string, string>>(
    () => {
      const initial: Record<string, string> = {}
      if (order) {
        for (const line of order.lines) {
          if (compareDecimals(line.pendingQuantity, "0") > 0) {
            initial[line.variantId] = line.pendingQuantity
          }
        }
      }
      return initial
    },
  )
  const [receiveNotes, setReceiveNotes] = useState("")
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [cancelReason, setCancelReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState<"receive" | "cancel" | null>(
    null,
  )

  if (!order) return null

  const supplier = supplierMap.get(order.supplierId)
  const warehouse = warehouseMap.get(order.warehouseId)
  const canReceive =
    canWrite && (order.status === "ordered" || order.status === "partial")
  const canCancel = canWrite && order.status === "ordered"

  async function handleReceive() {
    if (!order) return
    const linesToReceive: { variantId: string; quantity: string }[] = []

    for (const line of order.lines) {
      if (compareDecimals(line.pendingQuantity, "0") <= 0) continue
      const raw = (receiveDraft[line.variantId] ?? "").trim()
      if (raw === "" || raw === "0" || raw === "0.000") continue

      const qtyErr = validateStockQuantity(raw, "in")
      if (qtyErr) {
        setError(qtyErr)
        return
      }
      const normalized = normalizeQuantityString(raw)
      if (compareDecimals(normalized, line.pendingQuantity) > 0) {
        setError("La cantidad a recibir no puede superar el pendiente.")
        return
      }
      linesToReceive.push({ variantId: line.variantId, quantity: normalized })
    }

    if (linesToReceive.length === 0) {
      setError("Indica al menos una cantidad mayor que cero para recibir.")
      return
    }

    setSubmitting("receive")
    setError(null)
    try {
      await receivePurchaseOrder(order.id, {
        lines: linesToReceive,
        notes: receiveNotes.trim() !== "" ? receiveNotes.trim() : undefined,
      })
      onOpenChange(false)
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(null)
    }
  }

  async function handleCancel() {
    if (!order) return
    const trimmed = cancelReason.trim()
    if (trimmed === "") {
      setError("Indica el motivo de cancelación.")
      return
    }
    setSubmitting("cancel")
    setError(null)
    try {
      await cancelPurchaseOrder(order.id, trimmed)
      onOpenChange(false)
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(null)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen)
      }}
      disablePointerDismissal={submitting !== null || confirmingCancel}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span>Orden de compra</span>
            <span className="font-mono text-sm font-normal text-text-secondary">
              {shortId(order.id)}
            </span>
            {order.status === "ordered" ? (
              <Badge variant="warning">
                <Truck aria-hidden="true" />
                Pendiente
              </Badge>
            ) : order.status === "partial" ? (
              <Badge variant="warning">
                <PackageCheck aria-hidden="true" />
                Parcial
              </Badge>
            ) : order.status === "received" ? (
              <Badge variant="success">
                <CheckCircle2 aria-hidden="true" />
                Recibida
              </Badge>
            ) : (
              <Badge variant="neutral">
                <Ban aria-hidden="true" />
                Cancelada
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            Proveedor:{" "}
            <strong className="text-foreground">
              {supplier ? supplier.name : shortId(order.supplierId)}
            </strong>{" "}
            · Almacén:{" "}
            <strong className="text-foreground">
              {warehouse ? warehouse.name : shortId(order.warehouseId)}
            </strong>{" "}
            · {formatDateTime(order.orderedAt)}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface-muted p-3 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-text-secondary">
                Subtotal
              </p>
              <p className="font-semibold text-foreground tabular-nums">
                {formatMoney(order.subtotal)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-text-secondary">
                Impuestos
              </p>
              <p className="font-semibold text-foreground tabular-nums">
                {formatMoney(order.taxTotal)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-text-secondary">Total</p>
              <p className="font-bold text-foreground tabular-nums">
                {formatMoney(order.total)}
              </p>
            </div>
          </div>

          {order.cancelReason ? (
            <div className="rounded-md border border-danger-border bg-danger-tint px-3 py-2 text-sm text-danger">
              <span className="font-semibold">Motivo de cancelación: </span>
              {order.cancelReason}
            </div>
          ) : null}

          <div className="max-h-72 overflow-y-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto / Variante</TableHead>
                  <TableHead className="text-right">Costo unit.</TableHead>
                  <TableHead className="text-right">Recibido / Pedido</TableHead>
                  {canReceive ? (
                    <TableHead className="text-right">Recibir ahora</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.lines.map((line) => {
                  const variant = variantMap.get(line.variantId)
                  const hasPending =
                    compareDecimals(line.pendingQuantity, "0") > 0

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
                        {formatMoney(line.unitCost)}
                      </TableCell>
                      <TableCell className="amount text-sm">
                        <span className="font-semibold text-foreground">
                          {formatQuantity(line.receivedQuantity, 3)}
                        </span>
                        <span className="text-text-secondary">
                          {" / "}
                          {formatQuantity(line.orderedQuantity, 3)}
                        </span>
                      </TableCell>
                      {canReceive ? (
                        <TableCell className="amount text-sm">
                          {hasPending ? (
                            <Input
                              aria-label={`Cantidad a recibir de ${variant?.variantSku ?? shortId(line.variantId)}`}
                              inputMode="decimal"
                              value={receiveDraft[line.variantId] ?? ""}
                              disabled={submitting !== null}
                              className="ml-auto w-28 text-right tabular-nums"
                              onChange={(e) => {
                                setReceiveDraft((current) => ({
                                  ...current,
                                  [line.variantId]: e.target.value,
                                }))
                                if (error) setError(null)
                              }}
                            />
                          ) : (
                            <Badge variant="success">Completo</Badge>
                          )}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          {canReceive && !confirmingCancel ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="po-receive-notes">
                Notas de recepción (opcional)
              </Label>
              <Input
                id="po-receive-notes"
                maxLength={500}
                value={receiveNotes}
                disabled={submitting !== null}
                placeholder="Número de remisión o factura del proveedor"
                onChange={(e) => setReceiveNotes(e.target.value)}
              />
            </div>
          ) : null}

          {confirmingCancel && canCancel ? (
            <div className="flex flex-col gap-2 rounded-lg border border-danger-border bg-danger-tint p-3">
              <Label htmlFor="po-cancel-reason">Motivo de cancelación</Label>
              <Textarea
                id="po-cancel-reason"
                rows={2}
                maxLength={500}
                value={cancelReason}
                disabled={submitting !== null}
                onChange={(e) => {
                  setCancelReason(e.target.value)
                  if (error) setError(null)
                }}
              />
            </div>
          ) : null}

          {error ? <FieldError>{error}</FieldError> : null}
        </div>

        <DialogFooter>
          <DialogClose
            render={
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={submitting !== null}
              />
            }
          >
            Cerrar
          </DialogClose>

          {confirmingCancel && canCancel ? (
            <>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={submitting !== null}
                onClick={() => {
                  setConfirmingCancel(false)
                  setError(null)
                }}
              >
                Volver
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="lg"
                disabled={submitting !== null}
                onClick={() => {
                  void handleCancel()
                }}
              >
                {submitting === "cancel" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : null}
                Cancelar orden
              </Button>
            </>
          ) : (
            <>
              {canCancel ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={submitting !== null}
                  onClick={() => {
                    setConfirmingCancel(true)
                    setError(null)
                  }}
                >
                  Anular orden
                </Button>
              ) : null}
              {canReceive ? (
                <Button
                  type="button"
                  variant="success"
                  size="lg"
                  disabled={submitting !== null}
                  onClick={() => {
                    void handleReceive()
                  }}
                >
                  {submitting === "receive" ? (
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <PackageCheck className="size-5" aria-hidden="true" />
                  )}
                  Recibir mercancía
                </Button>
              ) : null}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
