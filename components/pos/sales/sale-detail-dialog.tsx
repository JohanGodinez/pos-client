"use client"

import { useCallback, useState, type ReactNode } from "react"
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  CreditCard,
  Printer,
  RotateCcw,
  Undo2,
  Wallet,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAsyncResource } from "@/hooks/use-async-resource"
import { getCustomer, type Customer } from "@/lib/api/customers"
import { shortId, type VariantCatalogEntry, type Warehouse } from "@/lib/api/inventory"
import { getSale, type PaymentMethod, type SaleDto } from "@/lib/api/sales"
import { compareDecimals } from "@/lib/decimal"
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format"
import { ErrorState } from "@/components/pos/shared/error-state"
import { SaleReceiptDialog } from "./sale-receipt-dialog"
import { SaleRecordStatusBadge } from "./sale-record-status-badge"
import { SaleReturnDialog } from "./sale-return-dialog"
import { SaleVoidDialog } from "./sale-void-dialog"

const LINE_SKELETON_ROWS = [0, 1, 2]

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  credit: "Crédito",
}

function renderPaymentMethodIcon(method: PaymentMethod): ReactNode {
  switch (method) {
    case "cash":
      return <Banknote className="size-4 text-text-muted" aria-hidden="true" />
    case "card":
      return <CreditCard className="size-4 text-text-muted" aria-hidden="true" />
    case "transfer":
      return (
        <ArrowLeftRight className="size-4 text-text-muted" aria-hidden="true" />
      )
    case "credit":
      return <Wallet className="size-4 text-text-muted" aria-hidden="true" />
  }
}

/**
 * Diálogo de detalle de venta (`GET /sales/:id`) con líneas, pagos, totales
 * y acceso a la anulación para `supervisor` y `admin`.
 */
export function SaleDetailDialog({
  saleId,
  open,
  onOpenChange,
  warehouseMap,
  variantMap,
  canVoid,
  onSaleVoided,
}: {
  saleId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  warehouseMap: ReadonlyMap<string, Warehouse>
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  canVoid: boolean
  onSaleVoided: (updatedSale: SaleDto) => void
}) {
  const [reloadToken, setReloadToken] = useState(0)
  const [voidDialogOpen, setVoidDialogOpen] = useState(false)
  const [voidDialogSession, setVoidDialogSession] = useState(0)
  const [returnDialogOpen, setReturnDialogOpen] = useState(false)
  const [returnDialogSession, setReturnDialogSession] = useState(0)
  const [voidedSnapshot, setVoidedSnapshot] = useState<SaleDto | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)

  const loadSale = useCallback(
    (signal: AbortSignal) => getSale(saleId, signal),
    [saleId],
  )
  const saleResource = useAsyncResource(
    open ? `${saleId}|${reloadToken}` : `closed|${saleId}`,
    loadSale,
  )

  const activeSale: SaleDto | null =
    voidedSnapshot !== null && voidedSnapshot.id === saleId
      ? voidedSnapshot
      : saleResource.status === "ready"
        ? saleResource.data
        : null

  const customerId = activeSale?.customerId ?? null
  const loadCustomer = useCallback(
    (signal: AbortSignal): Promise<Customer | null> =>
      customerId !== null ? getCustomer(customerId, signal) : Promise.resolve(null),
    [customerId],
  )
  const customerResource = useAsyncResource(
    open && customerId !== null ? `sale-customer|${customerId}` : "sale-customer|none",
    loadCustomer,
  )
  const customer =
    customerResource.status === "ready" ? customerResource.data : null

  const warehouse =
    activeSale !== null ? warehouseMap.get(activeSale.warehouseId) : undefined
  const hasLineDiscount =
    activeSale !== null &&
    compareDecimals(activeSale.lineDiscountTotal, "0") > 0
  const hasTicketDiscount =
    activeSale !== null &&
    compareDecimals(activeSale.ticketDiscountAmount, "0") > 0
  const showDiscount =
    activeSale !== null && compareDecimals(activeSale.discountTotal, "0") > 0
  const allowVoid =
    canVoid && activeSale !== null && activeSale.status !== "voided"

  function handleOpenVoidDialog() {
    setVoidDialogSession((current) => current + 1)
    setVoidDialogOpen(true)
  }

  function handleVoided(updatedSale: SaleDto) {
    setVoidedSnapshot(updatedSale)
    setVoidDialogOpen(false)
    onSaleVoided(updatedSale)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>
              Detalle de venta{" "}
              <span className="font-mono text-text-secondary">
                {shortId(saleId)}
              </span>
            </DialogTitle>
            <DialogDescription>
              Consulta de líneas, impuestos y pagos registrados en la operación.
            </DialogDescription>
          </DialogHeader>

          {activeSale === null && saleResource.status === "loading" ? (
            <div aria-busy="true" className="flex flex-col gap-4">
              <div className="grid gap-3 rounded-lg border border-border bg-surface-muted p-4 sm:grid-cols-2">
                <div className="h-4 w-40 rounded-sm bg-border" />
                <div className="h-4 w-32 rounded-sm bg-border" />
                <div className="h-4 w-48 rounded-sm bg-border" />
                <div className="h-4 w-36 rounded-sm bg-border" />
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Producto / Variante</TableHead>
                    <TableHead className="text-right">Cant.</TableHead>
                    <TableHead className="text-right">Precio unit.</TableHead>
                    <TableHead className="text-right">Desc.</TableHead>
                    <TableHead className="text-right">Impuesto</TableHead>
                    <TableHead className="text-right">Subtotal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {LINE_SKELETON_ROWS.map((row) => (
                    <TableRow key={row}>
                      <TableCell>
                        <div className="h-4 w-48 rounded-sm bg-surface-muted" />
                      </TableCell>
                      <TableCell className="amount">
                        <div className="ml-auto h-4 w-12 rounded-sm bg-surface-muted" />
                      </TableCell>
                      <TableCell className="amount">
                        <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                      </TableCell>
                      <TableCell className="amount">
                        <div className="ml-auto h-4 w-14 rounded-sm bg-surface-muted" />
                      </TableCell>
                      <TableCell className="amount">
                        <div className="ml-auto h-4 w-14 rounded-sm bg-surface-muted" />
                      </TableCell>
                      <TableCell className="amount">
                        <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : activeSale === null && saleResource.status === "error" ? (
            <ErrorState
              message={saleResource.message}
              onRetry={() => setReloadToken((current) => current + 1)}
            />
          ) : activeSale !== null ? (
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center gap-2">
                <SaleRecordStatusBadge status={activeSale.status} />
                {activeSale.needsReview &&
                activeSale.status !== "pending_review" ? (
                  <Badge variant="warning">
                    <AlertTriangle aria-hidden="true" />
                    Requiere revisión
                  </Badge>
                ) : null}
              </div>

              <dl className="grid gap-3 rounded-lg border border-border bg-surface-muted p-4 text-sm sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <dt className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                    Fecha y hora
                  </dt>
                  <dd className="text-foreground tabular-nums">
                    {formatDateTime(activeSale.createdAt)}
                  </dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                    Almacén
                  </dt>
                  <dd className="text-foreground">
                    {warehouse
                      ? `${warehouse.name} (${warehouse.code})`
                      : shortId(activeSale.warehouseId)}
                  </dd>
                </div>
                {activeSale.customerId !== null ? (
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <dt className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                      Cliente
                    </dt>
                    <dd className="text-foreground">
                      {customer !== null
                        ? `${customer.name} (${customer.code})`
                        : shortId(activeSale.customerId)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex flex-col gap-1">
                  <dt className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                    UUID de caja
                  </dt>
                  <dd className="font-mono text-xs leading-4 break-all text-foreground">
                    {activeSale.clientUuid}
                  </dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                    Sesión de caja
                  </dt>
                  <dd className="font-mono text-xs leading-4 break-all text-foreground">
                    {activeSale.cashSessionId}
                  </dd>
                </div>
                {activeSale.notes !== null && activeSale.notes !== "" ? (
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <dt className="text-xs leading-4 font-semibold tracking-[0.04em] text-text-secondary uppercase">
                      Notas y motivo
                    </dt>
                    <dd className="whitespace-pre-line text-foreground">
                      {activeSale.notes}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <section aria-labelledby="sale-detail-lines-title" className="flex flex-col gap-2">
                <h3
                  id="sale-detail-lines-title"
                  className="text-base leading-6 font-semibold text-foreground"
                >
                  Líneas ({activeSale.lines.length})
                </h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto / Variante</TableHead>
                      <TableHead className="text-right">Cant.</TableHead>
                      <TableHead className="text-right">Precio unit.</TableHead>
                      <TableHead className="text-right">Desc.</TableHead>
                      <TableHead className="text-right">Impuesto</TableHead>
                      <TableHead className="text-right">Subtotal</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeSale.lines.map((line) => {
                      const variant = variantMap.get(line.variantId)
                      const hasTaxRate =
                        compareDecimals(line.taxRate, "0") > 0

                      return (
                        <TableRow key={line.id}>
                          <TableCell className="whitespace-normal">
                            <div className="flex flex-col">
                              <span className="font-semibold text-foreground">
                                {variant
                                  ? `${variant.productName} · ${variant.variantName}`
                                  : `Variante ${shortId(line.variantId)}`}
                              </span>
                              <span className="font-mono text-xs leading-4 text-text-secondary">
                                {variant?.variantSku ?? line.variantId}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="amount tabular-nums">
                            {formatQuantity(line.quantity, 3)}
                          </TableCell>
                          <TableCell className="amount">
                            {formatMoney(line.unitPrice)}
                          </TableCell>
                          <TableCell className="amount text-text-secondary">
                            {compareDecimals(line.discountAmount, "0") > 0
                              ? formatMoney(`-${line.discountAmount}`, {
                                  showSign: true,
                                })
                              : formatMoney(line.discountAmount)}
                          </TableCell>
                          <TableCell className="amount">
                            <div className="flex flex-col items-end">
                              <span className="text-foreground">
                                {formatMoney(line.taxAmount)}
                              </span>
                              {hasTaxRate ? (
                                <span className="text-xs leading-4 text-text-secondary tabular-nums">
                                  {line.taxRate}%
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="amount font-semibold text-foreground">
                            {formatMoney(line.lineTotal)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </section>

              <div className="grid gap-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <section aria-labelledby="sale-detail-payments-title" className="flex flex-col gap-2">
                  <h3
                    id="sale-detail-payments-title"
                    className="text-base leading-6 font-semibold text-foreground"
                  >
                    Pagos ({activeSale.payments.length})
                  </h3>
                  <div className="flex flex-col gap-2">
                    {activeSale.payments.map((payment) => (
                      <div
                        key={payment.id}
                        className="flex items-start justify-between gap-4 rounded-lg border border-border bg-surface p-3 text-sm"
                      >
                        <div className="flex min-w-0 flex-col gap-1">
                          <span className="inline-flex items-center gap-2 font-semibold text-foreground">
                            {renderPaymentMethodIcon(payment.method)}
                            {PAYMENT_METHOD_LABELS[payment.method]}
                          </span>
                          {payment.reference !== null &&
                          payment.reference !== "" ? (
                            <span className="font-mono text-xs leading-4 break-all text-text-secondary">
                              Ref.: {payment.reference}
                            </span>
                          ) : null}
                          {payment.tendered !== null ? (
                            <span className="text-xs leading-4 text-text-secondary tabular-nums">
                              Recibido: {formatMoney(payment.tendered)}
                              {payment.changeAmount !== null
                                ? ` · Cambio: ${formatMoney(payment.changeAmount)}`
                                : ""}
                            </span>
                          ) : null}
                        </div>
                        <span className="amount shrink-0 font-semibold text-foreground">
                          {formatMoney(payment.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section aria-labelledby="sale-detail-totals-title" className="flex flex-col gap-2">
                  <h3
                    id="sale-detail-totals-title"
                    className="text-base leading-6 font-semibold text-foreground"
                  >
                    Totales
                  </h3>
                  <dl className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4 text-sm">
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-text-secondary">Subtotal</dt>
                      <dd className="amount text-foreground">
                        {formatMoney(activeSale.subtotal)}
                      </dd>
                    </div>
                    {hasLineDiscount ? (
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-text-secondary">
                          Descuentos en líneas
                        </dt>
                        <dd className="amount text-foreground">
                          {formatMoney(`-${activeSale.lineDiscountTotal}`, {
                            showSign: true,
                          })}
                        </dd>
                      </div>
                    ) : null}
                    {hasTicketDiscount ? (
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-text-secondary">
                          Descuento al ticket
                        </dt>
                        <dd className="amount text-foreground">
                          {formatMoney(`-${activeSale.ticketDiscountAmount}`, {
                            showSign: true,
                          })}
                        </dd>
                      </div>
                    ) : null}
                    {showDiscount &&
                    ((hasLineDiscount && hasTicketDiscount) ||
                      (!hasLineDiscount && !hasTicketDiscount)) ? (
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-text-secondary">
                          {hasLineDiscount && hasTicketDiscount
                            ? "Descuento total"
                            : "Descuentos"}
                        </dt>
                        <dd className="amount text-foreground">
                          {formatMoney(`-${activeSale.discountTotal}`, {
                            showSign: true,
                          })}
                        </dd>
                      </div>
                    ) : null}
                    <div className="flex items-baseline justify-between gap-4">
                      <dt className="text-text-secondary">Impuestos</dt>
                      <dd className="amount text-foreground">
                        {formatMoney(activeSale.taxTotal)}
                      </dd>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-border pt-3">
                      <dt className="text-base leading-6 font-semibold text-foreground">
                        Total
                      </dt>
                      <dd className="amount text-2xl leading-8 font-bold text-foreground">
                        {formatMoney(activeSale.total)}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <DialogClose>Cerrar</DialogClose>
            {activeSale !== null ? (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => setReceiptOpen(true)}
              >
                <Printer className="size-5" aria-hidden="true" />
                Imprimir ticket
              </Button>
            ) : null}
            {allowVoid ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    setReturnDialogSession((c) => c + 1)
                    setReturnDialogOpen(true)
                  }}
                >
                  <Undo2 className="size-5" aria-hidden="true" />
                  Devolución parcial
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="lg"
                  onClick={handleOpenVoidDialog}
                >
                  <RotateCcw className="size-5" aria-hidden="true" />
                  Anular venta
                </Button>
              </>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {activeSale !== null && receiptOpen ? (
        <SaleReceiptDialog
          open={receiptOpen}
          onOpenChange={setReceiptOpen}
          sale={activeSale}
          variantMap={variantMap}
          warehouseName={
            warehouse ? `${warehouse.name} (${warehouse.code})` : undefined
          }
          customerName={
            customer !== null ? `${customer.name} (${customer.code})` : undefined
          }
        />
      ) : null}

      {allowVoid && activeSale !== null ? (
        <SaleReturnDialog
          key={returnDialogSession}
          sale={activeSale}
          open={returnDialogOpen}
          onOpenChange={setReturnDialogOpen}
          onReturned={() => {
            setReloadToken((current) => current + 1)
          }}
          variantMap={variantMap}
        />
      ) : null}

      {allowVoid ? (
        <SaleVoidDialog
          key={voidDialogSession}
          sale={activeSale}
          open={voidDialogOpen}
          onOpenChange={setVoidDialogOpen}
          onVoided={handleVoided}
        />
      ) : null}
    </>
  )
}
