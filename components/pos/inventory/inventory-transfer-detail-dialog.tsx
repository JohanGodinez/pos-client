"use client"

import { useState } from "react"
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Loader2,
  Truck,
} from "lucide-react"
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
  cancelTransfer,
  receiveTransfer,
  shortId,
  type StockTransfer,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { formatDateTime, formatQuantity } from "@/lib/format"
import { FieldError } from "@/components/pos/shared/field-error"

/** Diálogo de detalle de transferencia con acciones de recepción y cancelación. */
export function InventoryTransferDetailDialog({
  open,
  onOpenChange,
  transfer,
  warehouseMap,
  variantMap,
  canWrite,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  transfer: StockTransfer | null
  warehouseMap: ReadonlyMap<string, Warehouse>
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  canWrite: boolean
  onUpdated: () => void
}) {
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [cancelReason, setCancelReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState<"receive" | "cancel" | null>(
    null,
  )

  if (!transfer) {
    return null
  }

  const fromWarehouse = warehouseMap.get(transfer.fromWarehouseId)
  const toWarehouse = warehouseMap.get(transfer.toWarehouseId)
  const isInTransit = transfer.status === "in_transit"

  async function handleReceive() {
    if (!transfer) return
    setSubmitting("receive")
    setError(null)
    try {
      await receiveTransfer(transfer.id)
      onOpenChange(false)
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(null)
    }
  }

  async function handleCancel() {
    if (!transfer) return
    const trimmed = cancelReason.trim()
    if (trimmed === "") {
      setError("Indica el motivo de la cancelación.")
      return
    }
    if (trimmed.length > 500) {
      setError("El motivo admite como máximo 500 caracteres.")
      return
    }

    setSubmitting("cancel")
    setError(null)
    try {
      await cancelTransfer(transfer.id, { reason: trimmed })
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
        if (!submitting) {
          onOpenChange(nextOpen)
        }
      }}
      disablePointerDismissal={submitting !== null || confirmingCancel}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span>Transferencia</span>
            <span className="font-mono text-sm font-normal text-text-secondary">
              {shortId(transfer.id)}
            </span>
            {transfer.status === "in_transit" ? (
              <Badge variant="warning">
                <Truck aria-hidden="true" />
                En tránsito
              </Badge>
            ) : transfer.status === "received" ? (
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
            <span className="inline-flex flex-wrap items-center gap-2 text-foreground">
              <strong>
                {fromWarehouse
                  ? `${fromWarehouse.name} (${fromWarehouse.code})`
                  : shortId(transfer.fromWarehouseId)}
              </strong>
              <ArrowRight className="size-4 text-text-muted" aria-hidden="true" />
              <strong>
                {toWarehouse
                  ? `${toWarehouse.name} (${toWarehouse.code})`
                  : shortId(transfer.toWarehouseId)}
              </strong>
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface-muted p-3 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-text-secondary">
                Despachada
              </p>
              <p className="tabular-nums text-foreground">
                {formatDateTime(transfer.dispatchedAt)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-text-secondary">
                Recibida
              </p>
              <p className="tabular-nums text-foreground">
                {transfer.receivedAt
                  ? formatDateTime(transfer.receivedAt)
                  : "Pendiente"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-text-secondary">
                Cancelada
              </p>
              <p className="tabular-nums text-foreground">
                {transfer.cancelledAt
                  ? formatDateTime(transfer.cancelledAt)
                  : "—"}
              </p>
            </div>
          </div>

          {transfer.notes ? (
            <div className="text-sm">
              <span className="font-semibold text-foreground">Notas: </span>
              <span className="text-text-secondary">{transfer.notes}</span>
            </div>
          ) : null}

          {transfer.cancelReason ? (
            <div className="rounded-md border border-danger-border bg-danger-tint px-3 py-2 text-sm text-danger">
              <span className="font-semibold">Motivo de cancelación: </span>
              {transfer.cancelReason}
            </div>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Producto / Variante</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transfer.lines.map((line) => {
                const variant = variantMap.get(line.variantId)
                return (
                  <TableRow key={line.id}>
                    <TableCell className="font-mono text-sm">
                      {variant?.variantSku ?? shortId(line.variantId)}
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">
                          {variant?.productName ?? "Variante sin detalle"}
                        </span>
                        <span className="text-xs leading-4 text-text-secondary">
                          {variant
                            ? `${variant.variantName} · ${variant.unit}`
                            : line.variantId}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="amount text-sm font-semibold text-foreground">
                      {formatQuantity(line.quantity, 3)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>

          {confirmingCancel && isInTransit ? (
            <div className="flex flex-col gap-2 rounded-lg border border-danger-border bg-danger-tint p-3">
              <Label htmlFor="transfer-cancel-reason">
                Motivo de cancelación
              </Label>
              <Textarea
                id="transfer-cancel-reason"
                rows={2}
                maxLength={500}
                value={cancelReason}
                disabled={submitting !== null}
                placeholder="Explica por qué se cancela; el stock regresará al almacén origen"
                onChange={(event) => {
                  setCancelReason(event.target.value)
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

          {canWrite && isInTransit ? (
            confirmingCancel ? (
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
                  Cancelar transferencia
                </Button>
              </>
            ) : (
              <>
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
                  Cancelar envío
                </Button>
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
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-5" aria-hidden="true" />
                  )}
                  Confirmar recepción
                </Button>
              </>
            )
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
