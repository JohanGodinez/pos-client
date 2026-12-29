"use client"

import { useState, type FormEvent } from "react"
import { CheckCircle2, Loader2 } from "lucide-react"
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
import { closeCashSession, type CashSessionDetail } from "@/lib/api/cash"
import { getErrorMessage } from "@/lib/api/client"
import {
  normalizeDecimalString,
  subtractDecimals,
  validateDecimal,
} from "@/lib/decimal"
import { formatMoney } from "@/lib/format"
import { CashDifferenceBadge } from "./cash-difference-badge"
import { FieldError } from "@/components/pos/shared/field-error"
import {
  applyNumericKeypadKey,
  NumericKeypad,
  type NumericKeypadKey,
} from "@/components/pos/shared/numeric-keypad"

/**
 * Diálogo de arqueo y cierre de turno (`POST /cash-sessions/:id/close`).
 * Calcula en vivo la diferencia con `subtractDecimals` (sin `number`).
 */
export function CashCloseDialog({
  open,
  onOpenChange,
  session,
  onClosed,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: CashSessionDetail
  onClosed: (closed: CashSessionDetail) => void
}) {
  const [closingAmount, setClosingAmount] = useState("")
  const [notes, setNotes] = useState(session.notes ?? "")
  const [amountError, setAmountError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const trimmedAmount = closingAmount.trim()
  const previewValidation =
    trimmedAmount === "" ? null : validateDecimal(trimmedAmount, "amount")
  const previewDifference =
    trimmedAmount !== "" && previewValidation === null
      ? subtractDecimals(
          normalizeDecimalString(trimmedAmount),
          session.expectedAmount,
        )
      : null

  function handleKeypadPress(key: NumericKeypadKey) {
    setClosingAmount((current) => applyNumericKeypadKey(current, key, 10, 2))
    if (amountError !== null) {
      setAmountError(null)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) {
      return
    }

    if (trimmedAmount === "") {
      setAmountError("Introduce el efectivo contado en caja.")
      return
    }

    const validationError = validateDecimal(trimmedAmount, "amount")
    if (validationError !== null) {
      setAmountError(validationError)
      return
    }

    const trimmedNotes = notes.trim()
    setAmountError(null)
    setSubmitError(null)
    setSubmitting(true)

    try {
      const closed = await closeCashSession(session.id, {
        closingAmount: normalizeDecimalString(trimmedAmount),
        ...(trimmedNotes !== "" ? { notes: trimmedNotes } : {}),
      })
      onClosed(closed)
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
      disablePointerDismissal={trimmedAmount !== "" || submitting}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Arqueo y cierre de turno</DialogTitle>
          <DialogDescription>
            Introduce el efectivo contado para calcular la diferencia y cerrar
            el turno de caja.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4">
                <span className="text-sm leading-5 text-text-secondary">
                  Efectivo esperado
                </span>
                <span className="amount text-2xl leading-8 font-bold text-foreground">
                  {formatMoney(session.expectedAmount)}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={submitting}
                  onClick={() => {
                    setClosingAmount(session.expectedAmount)
                    setAmountError(null)
                  }}
                >
                  Usar esperado
                </Button>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="cash-close-amount">Monto contado</Label>
                <Input
                  id="cash-close-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={closingAmount}
                  disabled={submitting}
                  aria-invalid={amountError !== null || undefined}
                  aria-describedby={
                    amountError !== null ? "cash-close-amount-error" : undefined
                  }
                  className="amount text-xl leading-7 font-bold"
                  onChange={(event) => {
                    setClosingAmount(event.target.value)
                    if (amountError !== null) {
                      setAmountError(null)
                    }
                  }}
                />
                {amountError !== null ? (
                  <FieldError id="cash-close-amount-error">
                    {amountError}
                  </FieldError>
                ) : null}
              </div>

              {previewDifference !== null ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3">
                  <CashDifferenceBadge difference={previewDifference} />
                  <span className="amount text-xl leading-7 font-bold text-foreground">
                    {formatMoney(previewDifference, { showSign: true })}
                  </span>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <Label htmlFor="cash-close-notes">Notas de cierre (opcional)</Label>
                <Textarea
                  id="cash-close-notes"
                  placeholder="Observaciones del arqueo"
                  value={notes}
                  maxLength={500}
                  disabled={submitting}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-col justify-end">
              <NumericKeypad
                onKeyPress={handleKeypadPress}
                disabled={submitting}
                label="Teclado numérico para monto contado"
              />
            </div>
          </div>

          {submitError !== null ? (
            <FieldError>{submitError}</FieldError>
          ) : null}

          <DialogFooter>
            <DialogClose disabled={submitting}>Cancelar</DialogClose>
            <Button
              type="submit"
              variant="success"
              size="xl"
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-6" aria-hidden="true" />
              )}
              Confirmar cierre
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
