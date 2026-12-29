"use client"

import { useState, type FormEvent } from "react"
import { ArrowDownLeft, ArrowUpRight, Loader2 } from "lucide-react"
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
import { Textarea } from "@/components/ui/textarea"
import {
  addCashMovement,
  type CashMovementDto,
  type CashMovementType,
} from "@/lib/api/cash"
import { getErrorMessage } from "@/lib/api/client"
import { normalizeDecimalString, validatePositiveAmount } from "@/lib/decimal"
import { cn } from "@/lib/utils"
import { FieldError } from "@/components/pos/shared/field-error"

/**
 * Diálogo para registrar una entrada o salida manual de efectivo en el turno
 * activo (`POST /cash-sessions/:id/movements`).
 */
export function CashMovementDialog({
  open,
  onOpenChange,
  sessionId,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
  onSaved: (movement: CashMovementDto) => void
}) {
  const [type, setType] = useState<CashMovementType>("in")
  const [amount, setAmount] = useState("")
  const [reason, setReason] = useState("")
  const [amountError, setAmountError] = useState<string | null>(null)
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const hasChanges = amount.trim() !== "" || reason.trim() !== ""

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) {
      return
    }

    const nextAmountError = validatePositiveAmount(amount)
    const trimmedReason = reason.trim()
    const nextReasonError =
      trimmedReason === ""
        ? "Introduce el motivo del movimiento."
        : trimmedReason.length > 500
          ? "El motivo admite como máximo 500 caracteres."
          : null

    setAmountError(nextAmountError)
    setReasonError(nextReasonError)
    setSubmitError(null)

    if (nextAmountError !== null || nextReasonError !== null) {
      return
    }

    setSubmitting(true)
    try {
      const movement = await addCashMovement(sessionId, {
        type,
        amount: normalizeDecimalString(amount),
        reason: trimmedReason,
      })
      onSaved(movement)
      onOpenChange(false)
    } catch (error) {
      setSubmitError(getErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      disablePointerDismissal={hasChanges || submitting}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Registrar movimiento de efectivo</DialogTitle>
          <DialogDescription>
            Añade una entrada o salida manual al cajón del turno activo.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <span className="text-sm leading-5 font-semibold text-foreground">
              Tipo de movimiento
            </span>
            <div
              role="radiogroup"
              aria-label="Tipo de movimiento"
              className="grid grid-cols-2 gap-2 rounded-lg bg-surface-muted p-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={type === "in"}
                disabled={submitting}
                onClick={() => setType("in")}
                className={cn(
                  "flex h-12 items-center justify-center gap-2 rounded-md px-4 text-sm leading-5 font-semibold transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  type === "in"
                    ? "bg-surface text-success shadow-sm"
                    : "text-text-secondary hover:text-foreground",
                )}
              >
                <ArrowDownLeft className="size-5" aria-hidden="true" />
                Entrada
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={type === "out"}
                disabled={submitting}
                onClick={() => setType("out")}
                className={cn(
                  "flex h-12 items-center justify-center gap-2 rounded-md px-4 text-sm leading-5 font-semibold transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  type === "out"
                    ? "bg-surface text-danger shadow-sm"
                    : "text-text-secondary hover:text-foreground",
                )}
              >
                <ArrowUpRight className="size-5" aria-hidden="true" />
                Salida
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="cash-movement-amount">Importe</Label>
            <Input
              id="cash-movement-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              disabled={submitting}
              aria-invalid={amountError !== null || undefined}
              aria-describedby={
                amountError !== null ? "cash-movement-amount-error" : undefined
              }
              className="amount font-semibold"
              onChange={(event) => {
                setAmount(event.target.value)
                if (amountError !== null) {
                  setAmountError(null)
                }
              }}
            />
            {amountError !== null ? (
              <FieldError id="cash-movement-amount-error">
                {amountError}
              </FieldError>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="cash-movement-reason">Motivo</Label>
            <Textarea
              id="cash-movement-reason"
              placeholder={
                type === "in"
                  ? "Por ejemplo: reposición de cambio"
                  : "Por ejemplo: pago a proveedor o retiro parcial"
              }
              value={reason}
              maxLength={500}
              disabled={submitting}
              aria-invalid={reasonError !== null || undefined}
              aria-describedby={
                reasonError !== null ? "cash-movement-reason-error" : undefined
              }
              onChange={(event) => {
                setReason(event.target.value)
                if (reasonError !== null) {
                  setReasonError(null)
                }
              }}
            />
            {reasonError !== null ? (
              <FieldError id="cash-movement-reason-error">
                {reasonError}
              </FieldError>
            ) : null}
          </div>

          {submitError !== null ? (
            <FieldError>{submitError}</FieldError>
          ) : null}

          <DialogFooter>
            <DialogClose disabled={submitting}>Cancelar</DialogClose>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              Guardar movimiento
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
