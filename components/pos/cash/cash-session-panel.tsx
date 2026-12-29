"use client"

import { useState, type FormEvent } from "react"
import {
  ArrowDownLeft,
  ArrowUpRight,
  CircleCheck,
  Clock,
  Loader2,
  Lock,
  Plus,
  Wallet,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
import { openCashSession, type CashSessionDetail } from "@/lib/api/cash"
import { getErrorMessage } from "@/lib/api/client"
import type { Warehouse } from "@/lib/api/inventory"
import { normalizeDecimalString, validateDecimal } from "@/lib/decimal"
import { formatDateTime, formatMoney } from "@/lib/format"
import { CashCloseDialog } from "./cash-close-dialog"
import { CashDifferenceBadge } from "./cash-difference-badge"
import { CashMovementDialog } from "./cash-movement-dialog"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { FieldError } from "@/components/pos/shared/field-error"

/**
 * Gestión completa del turno de caja para el almacén seleccionado:
 * apertura con fondo inicial, resumen de efectivo, movimientos y cierre con
 * arqueo.
 */
export function CashSessionPanel({
  warehouse,
  session,
  sessionStatus,
  sessionError,
  lastClosedSession,
  canCreateCash,
  canUpdateCash,
  onRetrySession,
  onSessionOpened,
  onMovementAdded,
  onSessionClosed,
}: {
  warehouse: Warehouse | null
  session: CashSessionDetail | null
  sessionStatus: "loading" | "ready" | "error"
  sessionError: string | null
  lastClosedSession: CashSessionDetail | null
  canCreateCash: boolean
  canUpdateCash: boolean
  onRetrySession: () => void
  onSessionOpened: (opened: CashSessionDetail) => void
  onMovementAdded: () => void
  onSessionClosed: (closed: CashSessionDetail) => void
}) {
  const [openingAmount, setOpeningAmount] = useState("0.00")
  const [openingNotes, setOpeningNotes] = useState("")
  const [openingError, setOpeningError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [openingSubmitting, setOpeningSubmitting] = useState(false)

  const [movementDialogOpen, setMovementDialogOpen] = useState(false)
  const [movementDialogKey, setMovementDialogKey] = useState(0)
  const [closeDialogOpen, setCloseDialogOpen] = useState(false)
  const [closeDialogKey, setCloseDialogKey] = useState(0)

  if (warehouse === null) {
    return (
      <Card>
        <EmptyState
          icon={Wallet}
          title="Selecciona un almacén"
          description="Elige un almacén para consultar o abrir el turno de caja."
        />
      </Card>
    )
  }

  if (sessionStatus === "loading") {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Cargando turno de caja">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-24 rounded-lg border border-border bg-surface-muted"
            />
          ))}
        </div>
        <div className="h-64 rounded-lg border border-border bg-surface-muted" />
      </div>
    )
  }

  if (sessionStatus === "error") {
    return (
      <Card>
        <ErrorState
          message={sessionError ?? "No se pudo cargar el turno de caja."}
          onRetry={onRetrySession}
        />
      </Card>
    )
  }

  async function handleOpenSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canCreateCash || warehouse === null || openingSubmitting) {
      return
    }

    const validationError = validateDecimal(openingAmount, "amount")
    if (validationError !== null) {
      setOpeningError(validationError)
      return
    }

    const trimmedNotes = openingNotes.trim()
    setOpeningError(null)
    setSubmitError(null)
    setOpeningSubmitting(true)

    try {
      const opened = await openCashSession({
        warehouseId: warehouse.id,
        openingAmount: normalizeDecimalString(openingAmount),
        ...(trimmedNotes !== "" ? { notes: trimmedNotes } : {}),
      })
      setOpeningAmount("0.00")
      setOpeningNotes("")
      onSessionOpened(opened)
    } catch (error) {
      setSubmitError(getErrorMessage(error))
    } finally {
      setOpeningSubmitting(false)
    }
  }

  if (session === null) {
    return (
      <div className="flex flex-col gap-4">
        {lastClosedSession !== null &&
        lastClosedSession.warehouseId === warehouse.id ? (
          <Card className="border-success-border bg-success-tint">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <CircleCheck className="size-5 text-success" aria-hidden="true" />
                Turno cerrado correctamente
              </CardTitle>
              <CardAction>
                {lastClosedSession.difference !== null ? (
                  <CashDifferenceBadge difference={lastClosedSession.difference} />
                ) : null}
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-1">
                  <span className="text-xs leading-4 font-medium text-text-secondary uppercase tracking-[0.04em]">
                    Fondo inicial
                  </span>
                  <span className="amount text-lg leading-7 font-semibold text-foreground">
                    {formatMoney(lastClosedSession.openingAmount)}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs leading-4 font-medium text-text-secondary uppercase tracking-[0.04em]">
                    Monto esperado
                  </span>
                  <span className="amount text-lg leading-7 font-semibold text-foreground">
                    {formatMoney(lastClosedSession.expectedAmount)}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs leading-4 font-medium text-text-secondary uppercase tracking-[0.04em]">
                    Monto contado
                  </span>
                  <span className="amount text-lg leading-7 font-semibold text-foreground">
                    {formatMoney(lastClosedSession.closingAmount ?? "0.00")}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs leading-4 font-medium text-text-secondary uppercase tracking-[0.04em]">
                    Diferencia
                  </span>
                  <span className="amount text-lg leading-7 font-bold text-foreground">
                    {formatMoney(lastClosedSession.difference ?? "0.00", {
                      showSign: true,
                    })}
                  </span>
                </div>
              </div>
              {lastClosedSession.closedAt !== null ? (
                <p className="mt-3 text-xs leading-4 text-text-secondary tabular-nums">
                  Cerrado el {formatDateTime(lastClosedSession.closedAt)}.
                </p>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {canCreateCash ? (
          <Card className="max-w-[640px]">
            <CardHeader>
              <CardTitle>Abrir turno de caja</CardTitle>
              <CardDescription>
                No hay un turno abierto en {warehouse.name} ({warehouse.code}).
                Registra el fondo inicial para comenzar a cobrar.
              </CardDescription>
              <CardAction>
                <Badge variant="neutral">
                  <Clock aria-hidden="true" />
                  Turno cerrado
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleOpenSubmit}
                className="flex flex-col gap-4"
                noValidate
              >
                <div className="flex flex-col gap-2">
                  <Label htmlFor="open-cash-amount">Fondo inicial</Label>
                  <Input
                    id="open-cash-amount"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    value={openingAmount}
                    disabled={openingSubmitting}
                    aria-invalid={openingError !== null || undefined}
                    aria-describedby={
                      openingError !== null
                        ? "open-cash-amount-error"
                        : undefined
                    }
                    className="amount text-xl leading-7 font-bold"
                    onChange={(event) => {
                      setOpeningAmount(event.target.value)
                      if (openingError !== null) {
                        setOpeningError(null)
                      }
                    }}
                  />
                  {openingError !== null ? (
                    <FieldError id="open-cash-amount-error">
                      {openingError}
                    </FieldError>
                  ) : (
                    <p className="text-xs leading-4 text-text-secondary">
                      Efectivo disponible al iniciar el turno. Deja 0.00 si la
                      caja abre vacía.
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="open-cash-notes">Notas (opcional)</Label>
                  <Textarea
                    id="open-cash-notes"
                    placeholder="Observaciones de apertura"
                    value={openingNotes}
                    maxLength={500}
                    disabled={openingSubmitting}
                    onChange={(event) => setOpeningNotes(event.target.value)}
                  />
                </div>

                {submitError !== null ? (
                  <FieldError>{submitError}</FieldError>
                ) : null}

                <div className="flex justify-end gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    disabled={openingSubmitting}
                  >
                    {openingSubmitting ? (
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Wallet className="size-5" aria-hidden="true" />
                    )}
                    Abrir turno
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <EmptyState
              icon={Wallet}
              title="No hay un turno abierto"
              description={`No hay un turno activo en ${warehouse.name} (${warehouse.code}) y tu cuenta no tiene permisos para abrir caja.`}
            />
          </Card>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success">
            <Clock aria-hidden="true" />
            Turno abierto
          </Badge>
          <span className="text-sm leading-5 text-text-secondary tabular-nums">
            Abierto el {formatDateTime(session.openedAt)} · {warehouse.name}
          </span>
        </div>

        {canCreateCash || canUpdateCash ? (
          <div className="flex flex-wrap items-center gap-2">
            {canCreateCash ? (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => {
                  setMovementDialogKey((current) => current + 1)
                  setMovementDialogOpen(true)
                }}
              >
                <Plus className="size-5" aria-hidden="true" />
                Registrar movimiento
              </Button>
            ) : null}
            {canUpdateCash ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                onClick={() => {
                  setCloseDialogKey((current) => current + 1)
                  setCloseDialogOpen(true)
                }}
              >
                <Lock className="size-5" aria-hidden="true" />
                Cerrar turno
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="gap-1">
          <span className="text-sm leading-5 text-text-secondary">
            Fondo inicial
          </span>
          <span className="amount text-2xl leading-8 font-bold text-foreground">
            {formatMoney(session.openingAmount)}
          </span>
        </Card>
        <Card className="gap-1">
          <span className="text-sm leading-5 text-text-secondary">
            Entradas de efectivo
          </span>
          <span className="amount text-2xl leading-8 font-bold text-success">
            {formatMoney(session.cashInTotal)}
          </span>
        </Card>
        <Card className="gap-1">
          <span className="text-sm leading-5 text-text-secondary">
            Salidas de efectivo
          </span>
          <span className="amount text-2xl leading-8 font-bold text-danger">
            {formatMoney(session.cashOutTotal)}
          </span>
        </Card>
        <Card className="gap-1">
          <span className="text-sm leading-5 text-text-secondary">
            Efectivo esperado
          </span>
          <span className="amount text-2xl leading-8 font-bold text-foreground">
            {formatMoney(session.expectedAmount)}
          </span>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos del turno</CardTitle>
        </CardHeader>
        <CardContent>
          {session.movements.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Sin movimientos todavía"
              description="Las ventas en efectivo y las entradas o salidas manuales aparecerán aquí."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha y hora</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Motivo</TableHead>
                  <TableHead className="text-right">Importe</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {session.movements.map((movement) => (
                  <TableRow key={movement.id}>
                    <TableCell className="text-sm text-text-secondary tabular-nums">
                      {formatDateTime(movement.createdAt)}
                    </TableCell>
                    <TableCell>
                      {movement.type === "in" ? (
                        <Badge variant="success">
                          <ArrowDownLeft aria-hidden="true" />
                          Entrada
                        </Badge>
                      ) : (
                        <Badge variant="danger">
                          <ArrowUpRight aria-hidden="true" />
                          Salida
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-foreground">
                      <span>{movement.reason}</span>
                      {movement.saleId !== null ? (
                        <Badge variant="neutral" className="ml-2">
                          Venta
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="amount font-semibold text-foreground">
                      {formatMoney(
                        movement.type === "out"
                          ? `-${movement.amount}`
                          : movement.amount,
                        { showSign: true },
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {canCreateCash ? (
        <CashMovementDialog
          key={`movement-${movementDialogKey}`}
          open={movementDialogOpen}
          onOpenChange={setMovementDialogOpen}
          sessionId={session.id}
          onSaved={() => onMovementAdded()}
        />
      ) : null}

      {canUpdateCash ? (
        <CashCloseDialog
          key={`close-${closeDialogKey}`}
          open={closeDialogOpen}
          onOpenChange={setCloseDialogOpen}
          session={session}
          onClosed={onSessionClosed}
        />
      ) : null}
    </div>
  )
}
