"use client"

import { useState } from "react"
import { AlertTriangle, Loader2 } from "lucide-react"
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
import { Textarea } from "@/components/ui/textarea"
import { getErrorMessage } from "@/lib/api/client"
import { shortId } from "@/lib/api/inventory"
import { voidSale, type SaleDto } from "@/lib/api/sales"
import { compareDecimals, sumDecimals } from "@/lib/decimal"
import { formatDateTime, formatMoney } from "@/lib/format"
import { FieldError } from "@/components/pos/shared/field-error"

const MAX_REASON_LENGTH = 500

/**
 * Diálogo de anulación / devolución de venta (`POST /sales/:id/void`).
 *
 * Cumple `DESIGN.md`, sección 6: el botón destructivo usa verbo explícito
 * ("Anular venta") y `type="button"` para no activarse con Enter.
 */
export function SaleVoidDialog({
  sale,
  open,
  onOpenChange,
  onVoided,
}: {
  sale: SaleDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onVoided: (updatedSale: SaleDto) => void
}) {
  const [reason, setReason] = useState("")
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [apiError, setApiError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const cashAmounts = sale.payments
    .filter((item) => item.method === "cash")
    .map((item) => item.amount)
  const cashRefundTotal =
    cashAmounts.length > 0 ? sumDecimals(cashAmounts) : "0.00"
  const hasCashRefund = compareDecimals(cashRefundTotal, "0") > 0

  async function handleConfirm() {
    const trimmed = reason.trim()
    if (trimmed.length === 0) {
      setReasonError("El motivo de anulación es obligatorio.")
      return
    }
    if (trimmed.length > MAX_REASON_LENGTH) {
      setReasonError(
        `El motivo no puede superar los ${MAX_REASON_LENGTH} caracteres.`,
      )
      return
    }

    setReasonError(null)
    setApiError(null)
    setIsSubmitting(true)

    try {
      const updated = await voidSale(sale.id, { reason: trimmed })
      setReason("")
      onVoided(updated)
      onOpenChange(false)
    } catch (caught) {
      setApiError(getErrorMessage(caught))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) {
          onOpenChange(nextOpen)
        }
      }}
      disablePointerDismissal={isSubmitting || reason.trim().length > 0}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Anular / devolver venta</DialogTitle>
          <DialogDescription>
            Esta acción marca la venta{" "}
            <span className="font-mono text-foreground">{shortId(sale.id)}</span>{" "}
            como anulada y revierte las existencias mediante movimientos de
            entrada inmutables.
          </DialogDescription>
        </DialogHeader>

        <dl className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4 text-sm">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-text-secondary">Fecha</dt>
            <dd className="text-foreground tabular-nums">
              {formatDateTime(sale.createdAt)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-text-secondary">Total de la venta</dt>
            <dd className="amount font-semibold text-foreground">
              {formatMoney(sale.total)}
            </dd>
          </div>
        </dl>

        {hasCashRefund ? (
          <div
            role="note"
            className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-tint p-3 text-sm leading-5 text-warning"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p>
              Incluye un pago en efectivo de{" "}
              <span className="font-semibold tabular-nums">
                {formatMoney(cashRefundTotal)}
              </span>
              . Se registrará un egreso de caja en el turno abierto del almacén;
              si no hay un turno abierto, la anulación será rechazada.
            </p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="void-sale-reason">Motivo de anulación</Label>
          <Textarea
            id="void-sale-reason"
            value={reason}
            maxLength={MAX_REASON_LENGTH}
            disabled={isSubmitting}
            aria-invalid={reasonError !== null}
            aria-describedby={
              reasonError !== null
                ? "void-sale-reason-error"
                : "void-sale-reason-help"
            }
            placeholder="Describe el motivo de la anulación o devolución"
            onChange={(event) => {
              setReason(event.target.value)
              if (reasonError !== null) {
                setReasonError(null)
              }
              if (apiError !== null) {
                setApiError(null)
              }
            }}
          />
          {reasonError !== null ? (
            <FieldError id="void-sale-reason-error">{reasonError}</FieldError>
          ) : (
            <p
              id="void-sale-reason-help"
              className="text-xs leading-4 text-text-secondary tabular-nums"
            >
              Obligatorio · {reason.trim().length}/{MAX_REASON_LENGTH} caracteres
            </p>
          )}
        </div>

        {apiError !== null ? <FieldError>{apiError}</FieldError> : null}

        <DialogFooter>
          <DialogClose disabled={isSubmitting}>Cancelar</DialogClose>
          <Button
            type="button"
            variant="destructive"
            size="lg"
            disabled={isSubmitting}
            onClick={() => {
              void handleConfirm()
            }}
          >
            {isSubmitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Anular venta
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
