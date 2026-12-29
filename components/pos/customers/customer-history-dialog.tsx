"use client"

import { useCallback, useState, type FormEvent } from "react"
import { Loader2, ReceiptText, Wallet } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAsyncResource } from "@/hooks/use-async-resource"
import { getErrorMessage } from "@/lib/api/client"
import {
  getCustomerCreditMovements,
  getCustomerSales,
  registerCustomerPayment,
  type Customer,
} from "@/lib/api/customers"
import { shortId } from "@/lib/api/inventory"
import {
  compareDecimals,
  normalizeDecimalString,
  validatePositiveAmount,
} from "@/lib/decimal"
import { formatDateTime, formatMoney } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { FieldError } from "@/components/pos/shared/field-error"
import { SaleRecordStatusBadge } from "@/components/pos/sales/sale-record-status-badge"

const PAYMENT_METHOD_LABELS: Record<"cash" | "card" | "transfer", string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
}

/** Diálogo con historial de compras, estado de cuenta y registro de abonos de un cliente. */
export function CustomerHistoryDialog({
  open,
  onOpenChange,
  customer,
  canWrite,
  onPaymentRegistered,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer: Customer | null
  canWrite: boolean
  onPaymentRegistered: () => void
}) {
  const [tab, setTab] = useState("compras")
  const [reload, setReload] = useState(0)

  const [payAmount, setPayAmount] = useState("")
  const [payMethod, setPayMethod] = useState<"cash" | "card" | "transfer">(
    "cash",
  )
  const [payRef, setPayRef] = useState("")
  const [payNotes, setPayNotes] = useState("")
  const [payError, setPayError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const loadHistory = useCallback(
    (signal: AbortSignal) => {
      if (!customer) return Promise.resolve(null)
      return getCustomerSales(customer.id, 50, signal)
    },
    [customer],
  )

  const loadLedger = useCallback(
    (signal: AbortSignal) => {
      if (!customer) return Promise.resolve(null)
      return getCustomerCreditMovements(customer.id, 50, signal)
    },
    [customer],
  )

  const history = useAsyncResource(
    `customer-history|${customer?.id ?? "none"}|${reload}`,
    loadHistory,
  )
  const ledger = useAsyncResource(
    `customer-ledger|${customer?.id ?? "none"}|${reload}`,
    loadLedger,
  )

  if (!customer) return null

  const activeCustomer =
    ledger.status === "ready" && ledger.data
      ? ledger.data.customer
      : history.status === "ready" && history.data
        ? history.data.customer
        : customer

  const hasDebt = compareDecimals(activeCustomer.creditBalance, "0") > 0

  async function handleRegisterPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!customer) return

    const amountError = validatePositiveAmount(payAmount)
    if (amountError !== null) {
      setPayError(amountError)
      return
    }
    const normalized = normalizeDecimalString(payAmount)
    if (compareDecimals(normalized, activeCustomer.creditBalance) > 0) {
      setPayError(
        `El abono no puede superar el saldo pendiente (${formatMoney(activeCustomer.creditBalance)}).`,
      )
      return
    }

    setSubmitting(true)
    setPayError(null)
    try {
      await registerCustomerPayment(customer.id, {
        amount: normalized,
        method: payMethod,
        reference: payRef.trim() !== "" ? payRef.trim() : undefined,
        notes: payNotes.trim() !== "" ? payNotes.trim() : undefined,
      })
      setPayAmount("")
      setPayRef("")
      setPayNotes("")
      setReload((current) => current + 1)
      onPaymentRegistered()
    } catch (err) {
      setPayError(getErrorMessage(err))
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
          <DialogTitle>
            {activeCustomer.name}{" "}
            <span className="font-mono text-sm font-normal text-text-secondary">
              ({activeCustomer.code})
            </span>
          </DialogTitle>
          <DialogDescription>
            Historial de compras, estado de cuenta y abonos de cuentas por
            cobrar.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card>
            <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
              Saldo por cobrar
            </p>
            <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
              {formatMoney(activeCustomer.creditBalance)}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
              Crédito disponible
            </p>
            <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
              {formatMoney(activeCustomer.availableCredit)}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
              Total comprado
            </p>
            <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
              {history.status === "ready" && history.data
                ? formatMoney(history.data.totalSpent)
                : "—"}
            </p>
          </Card>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="compras">Compras</TabsTrigger>
            <TabsTrigger value="credito">Estado de cuenta</TabsTrigger>
          </TabsList>

          <TabsContent value="compras" className="pt-3">
            {history.status === "loading" ? (
              <div className="h-24 rounded-lg bg-surface-muted" />
            ) : history.status === "error" ? (
              <ErrorState
                message={history.message}
                onRetry={() => setReload((current) => current + 1)}
              />
            ) : history.data && history.data.sales.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title="Sin compras registradas"
                description="Este cliente todavía no tiene ventas asociadas."
              />
            ) : history.data ? (
              <div className="max-h-72 overflow-y-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Folio</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.data.sales.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-sm text-text-secondary">
                          {shortId(item.id)}
                        </TableCell>
                        <TableCell className="text-sm text-text-secondary tabular-nums">
                          {formatDateTime(item.createdAt)}
                        </TableCell>
                        <TableCell>
                          <SaleRecordStatusBadge status={item.status} />
                        </TableCell>
                        <TableCell className="amount text-sm font-semibold text-foreground">
                          {formatMoney(item.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="credito" className="flex flex-col gap-4 pt-3">
            {canWrite && hasDebt ? (
              <form
                noValidate
                onSubmit={(event) => {
                  void handleRegisterPayment(event)
                }}
                className="flex flex-col gap-3 rounded-lg border border-border bg-surface-muted p-3"
              >
                <span className="text-sm font-semibold text-foreground">
                  Registrar abono
                </span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="cust-pay-amount">Importe</Label>
                    <Input
                      id="cust-pay-amount"
                      inputMode="decimal"
                      placeholder={activeCustomer.creditBalance}
                      value={payAmount}
                      disabled={submitting}
                      className="tabular-nums"
                      onChange={(e) => {
                        setPayAmount(e.target.value)
                        if (payError) setPayError(null)
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="cust-pay-method">Método</Label>
                    <Select
                      id="cust-pay-method"
                      value={payMethod}
                      disabled={submitting}
                      onChange={(e) =>
                        setPayMethod(
                          e.target.value as "cash" | "card" | "transfer",
                        )
                      }
                    >
                      <option value="cash">Efectivo</option>
                      <option value="card">Tarjeta</option>
                      <option value="transfer">Transferencia</option>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="cust-pay-ref">Referencia (opcional)</Label>
                    <Input
                      id="cust-pay-ref"
                      maxLength={120}
                      value={payRef}
                      disabled={submitting}
                      placeholder="Folio o comprobante"
                      onChange={(e) => setPayRef(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-60 flex-1 flex flex-col gap-1.5">
                    <Label htmlFor="cust-pay-notes">Notas (opcional)</Label>
                    <Input
                      id="cust-pay-notes"
                      maxLength={500}
                      value={payNotes}
                      disabled={submitting}
                      placeholder="Observación del abono"
                      onChange={(e) => setPayNotes(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="success"
                    size="lg"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Wallet className="size-5" aria-hidden="true" />
                    )}
                    Aplicar abono
                  </Button>
                </div>
                {payError ? <FieldError>{payError}</FieldError> : null}
              </form>
            ) : null}

            {ledger.status === "loading" ? (
              <div className="h-24 rounded-lg bg-surface-muted" />
            ) : ledger.status === "error" ? (
              <ErrorState
                message={ledger.message}
                onRetry={() => setReload((current) => current + 1)}
              />
            ) : ledger.data && ledger.data.movements.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="Sin movimientos de crédito"
                description="Los cargos por ventas a crédito y abonos aparecerán aquí."
              />
            ) : ledger.data ? (
              <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Detalle</TableHead>
                      <TableHead className="text-right">Importe</TableHead>
                      <TableHead className="text-right">Saldo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ledger.data.movements.map((mov) => (
                      <TableRow key={mov.id}>
                        <TableCell className="text-sm text-text-secondary tabular-nums">
                          {formatDateTime(mov.createdAt)}
                        </TableCell>
                        <TableCell>
                          {mov.type === "charge" ? (
                            <Badge variant="warning">Cargo</Badge>
                          ) : mov.type === "payment" ? (
                            <Badge variant="success">Abono</Badge>
                          ) : (
                            <Badge variant="neutral">Reversa</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-text-secondary">
                          {mov.reason}
                          {mov.paymentMethod
                            ? ` · ${PAYMENT_METHOD_LABELS[mov.paymentMethod]}`
                            : ""}
                        </TableCell>
                        <TableCell className="amount text-sm font-semibold text-foreground">
                          {formatMoney(mov.amount)}
                        </TableCell>
                        <TableCell className="amount text-sm text-text-secondary">
                          {formatMoney(mov.balanceAfter)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : null}
          </TabsContent>
        </Tabs>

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
            Cerrar
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
