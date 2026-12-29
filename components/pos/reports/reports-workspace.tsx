"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
import { listWarehouses, shortId } from "@/lib/api/inventory"
import {
  getInventoryReconciliation,
  getNoRotationReport,
  getSalesSummaryReport,
  getTopProductsReport,
  listAuditLogs,
} from "@/lib/api/reports"
import type { PaymentMethod } from "@/lib/api/sales"
import { downloadCsv } from "@/lib/csv"
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { useToast } from "@/components/pos/layout/toast-provider"

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  credit: "Crédito",
}

const ACTION_LABELS: Record<string, string> = {
  "sale.void": "Anulación de venta",
  "sale.return": "Devolución de venta",
  "inventory.adjustment": "Ajuste de inventario",
  "inventory.count_close": "Cierre de conteo físico",
  "customer.payment": "Abono de cliente",
  "purchase.receive": "Recepción de compra",
  "purchase.cancel": "Cancelación de compra",
  "role.permissions_update": "Cambio de permisos",
  "business_settings.update": "Configuración del negocio",
}

function defaultMonthStart(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  return `${y}-${m}-01`
}

function defaultToday(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

/** Pantalla de reportes gerenciales, conciliación de inventario y auditoría (`/reportes`). */
export function ReportsWorkspace() {
  const toast = useToast()
  const [tab, setTab] = useState("ventas")
  const [from, setFrom] = useState(defaultMonthStart)
  const [to, setTo] = useState(defaultToday)
  const [warehouseId, setWarehouseId] = useState("")
  const [noRotationDays, setNoRotationDays] = useState(30)
  const [reloadToken, setReloadToken] = useState(0)

  const fetchWarehouses = useCallback(
    (signal: AbortSignal) => listWarehouses({}, signal),
    [],
  )
  const warehouses = useAsyncResource("reports-warehouses", fetchWarehouses)
  const warehouseItems = useMemo(
    () => (warehouses.status === "ready" ? warehouses.data : []),
    [warehouses],
  )

  const commonFilters = useMemo(
    () => ({
      from: from !== "" ? from : undefined,
      to: to !== "" ? to : undefined,
      warehouseId: warehouseId !== "" ? warehouseId : undefined,
    }),
    [from, to, warehouseId],
  )

  const fetchSummary = useCallback(
    (signal: AbortSignal) => getSalesSummaryReport(commonFilters, signal),
    [commonFilters],
  )
  const summary = useAsyncResource(
    `rep-summary|${from}|${to}|${warehouseId}|${reloadToken}`,
    fetchSummary,
  )

  const fetchTop = useCallback(
    (signal: AbortSignal) =>
      getTopProductsReport({ ...commonFilters, limit: 30 }, signal),
    [commonFilters],
  )
  const topProducts = useAsyncResource(
    `rep-top|${from}|${to}|${warehouseId}|${reloadToken}`,
    fetchTop,
  )

  const fetchNoRotation = useCallback(
    (signal: AbortSignal) =>
      getNoRotationReport(
        {
          days: noRotationDays,
          warehouseId: warehouseId !== "" ? warehouseId : undefined,
          limit: 50,
        },
        signal,
      ),
    [noRotationDays, warehouseId],
  )
  const noRotation = useAsyncResource(
    `rep-norot|${noRotationDays}|${warehouseId}|${reloadToken}`,
    fetchNoRotation,
  )

  const fetchReconciliation = useCallback(
    (signal: AbortSignal) =>
      getInventoryReconciliation(
        { warehouseId: warehouseId !== "" ? warehouseId : undefined },
        signal,
      ),
    [warehouseId],
  )
  const reconciliation = useAsyncResource(
    `rep-rec|${warehouseId}|${reloadToken}`,
    fetchReconciliation,
  )

  const fetchAudit = useCallback(
    (signal: AbortSignal) => listAuditLogs({ limit: 100 }, signal),
    [],
  )
  const auditLogs = useAsyncResource(
    `rep-audit|${reloadToken}`,
    fetchAudit,
  )

  function reloadAll() {
    setReloadToken((c) => c + 1)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-xl leading-7 font-semibold text-foreground">
          Reportes y auditoría
        </h1>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rep-from">Desde</Label>
            <Input
              id="rep-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rep-to">Hasta</Label>
            <Input
              id="rep-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          <div className="flex min-w-52 flex-col gap-1.5">
            <Label htmlFor="rep-warehouse">Almacén</Label>
            <Select
              id="rep-warehouse"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
            >
              <option value="">Todos los almacenes</option>
              {warehouseItems.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name} ({wh.code})
                </option>
              ))}
            </Select>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={reloadAll}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Actualizar
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="ventas">Ventas y pagos</TabsTrigger>
          <TabsTrigger value="margenes">Productos y márgenes</TabsTrigger>
          <TabsTrigger value="rotacion">Sin rotación y conciliación</TabsTrigger>
          <TabsTrigger value="auditoria">Auditoría</TabsTrigger>
        </TabsList>

        <TabsContent value="ventas" className="flex flex-col gap-4">
          {summary.status === "error" ? (
            <Card>
              <ErrorState message={summary.message} onRetry={reloadAll} />
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
                    Ventas netas
                  </p>
                  <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
                    {summary.status === "ready"
                      ? formatMoney(summary.data.netSales)
                      : "—"}
                  </p>
                  <p className="mt-1 text-xs text-text-secondary tabular-nums">
                    {summary.status === "ready"
                      ? `${summary.data.saleCount} ventas`
                      : ""}
                  </p>
                </Card>

                <Card>
                  <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
                    Ticket promedio
                  </p>
                  <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
                    {summary.status === "ready"
                      ? formatMoney(summary.data.averageTicket)
                      : "—"}
                  </p>
                  <p className="mt-1 text-xs text-text-secondary tabular-nums">
                    {summary.status === "ready"
                      ? `Desc. ${formatMoney(summary.data.discountTotal)}`
                      : ""}
                  </p>
                </Card>

                <Card>
                  <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
                    Devoluciones
                  </p>
                  <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
                    {summary.status === "ready"
                      ? formatMoney(summary.data.returnsTotal)
                      : "—"}
                  </p>
                  <p className="mt-1 text-xs text-text-secondary tabular-nums">
                    {summary.status === "ready"
                      ? `Impuestos ${formatMoney(summary.data.taxTotal)}`
                      : ""}
                  </p>
                </Card>

                <Card>
                  <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
                    Anuladas / Revisión
                  </p>
                  <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
                    {summary.status === "ready"
                      ? `${summary.data.voidedCount} / ${summary.data.pendingReviewCount}`
                      : "—"}
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    Anuladas / pendientes offline
                  </p>
                </Card>
              </div>

              {summary.status === "ready" ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card className="gap-4">
                    <CardHeader>
                      <CardTitle>Cobros por método de pago</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Método</TableHead>
                            <TableHead className="text-right">Pagos</TableHead>
                            <TableHead className="text-right">Importe</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {summary.data.byPaymentMethod.map((row) => (
                            <TableRow key={row.method}>
                              <TableCell className="text-sm font-semibold text-foreground">
                                {METHOD_LABELS[row.method]}
                              </TableCell>
                              <TableCell className="amount text-sm text-text-secondary">
                                {row.count}
                              </TableCell>
                              <TableCell className="amount text-sm font-semibold text-foreground">
                                {formatMoney(row.amount)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>

                  <Card className="gap-4">
                    <CardHeader>
                      <CardTitle>Ventas por día</CardTitle>
                      {summary.data.byDay.length > 0 ? (
                        <CardAction>
                          <Button
                            type="button"
                            variant="secondary"
                            size="lg"
                            onClick={() => {
                              downloadCsv(
                                `ventas-por-dia-${from}-${to}.csv`,
                                ["Fecha", "Ventas", "Total"],
                                summary.data.byDay.map((row) => [
                                  row.date,
                                  row.saleCount,
                                  row.total,
                                ]),
                              )
                              toast.success("Reporte de ventas exportado a CSV.")
                            }}
                          >
                            <Download className="size-4" aria-hidden="true" />
                            Exportar CSV
                          </Button>
                        </CardAction>
                      ) : null}
                    </CardHeader>
                    <CardContent>
                      {summary.data.byDay.length === 0 ? (
                        <EmptyState
                          icon={BarChart3}
                          title="Sin ventas en el período"
                          description="Ajusta el rango de fechas o el almacén seleccionado."
                        />
                      ) : (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Fecha</TableHead>
                              <TableHead className="text-right">
                                Ventas
                              </TableHead>
                              <TableHead className="text-right">Total</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {summary.data.byDay.map((row) => (
                              <TableRow key={row.date}>
                                <TableCell className="font-mono text-sm text-foreground">
                                  {row.date}
                                </TableCell>
                                <TableCell className="amount text-sm text-text-secondary">
                                  {row.saleCount}
                                </TableCell>
                                <TableCell className="amount text-sm font-semibold text-foreground">
                                  {formatMoney(row.total)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      )}
                    </CardContent>
                  </Card>
                </div>
              ) : null}
            </>
          )}
        </TabsContent>

        <TabsContent value="margenes">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Productos más vendidos y márgenes</CardTitle>
              {topProducts.status === "ready" && topProducts.data.length > 0 ? (
                <CardAction>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => {
                      downloadCsv(
                        `productos-margenes-${from}-${to}.csv`,
                        [
                          "SKU",
                          "Producto",
                          "Variante",
                          "Unidades",
                          "Ingresos",
                          "Costo estimado",
                          "Margen bruto",
                          "% Margen",
                        ],
                        topProducts.data.map((item) => [
                          item.variantSku,
                          item.productName,
                          item.variantName,
                          item.quantitySold,
                          item.revenue,
                          item.estimatedCost,
                          item.grossMargin,
                          item.marginPercent,
                        ]),
                      )
                      toast.success("Reporte de márgenes exportado a CSV.")
                    }}
                  >
                    <Download className="size-4" aria-hidden="true" />
                    Exportar CSV
                  </Button>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              {topProducts.status === "loading" ? (
                <div className="h-32 rounded-lg bg-surface-muted" />
              ) : topProducts.status === "error" ? (
                <ErrorState message={topProducts.message} onRetry={reloadAll} />
              ) : topProducts.data.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title="Sin ventas de productos"
                  description="No hay ventas registradas en el período seleccionado."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto / Variante</TableHead>
                      <TableHead className="text-right">Unidades</TableHead>
                      <TableHead className="text-right">Ingresos</TableHead>
                      <TableHead className="text-right">Costo est.</TableHead>
                      <TableHead className="text-right">Margen bruto</TableHead>
                      <TableHead className="text-right">% Margen</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topProducts.data.map((item) => (
                      <TableRow key={item.variantId}>
                        <TableCell className="text-sm">
                          <div className="flex flex-col">
                            <span className="font-semibold text-foreground">
                              {item.productName}
                            </span>
                            <span className="text-xs leading-4 text-text-secondary">
                              <span className="font-mono">
                                {item.variantSku}
                              </span>{" "}
                              · {item.variantName}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="amount text-sm text-foreground">
                          {formatQuantity(item.quantitySold, 3)}
                        </TableCell>
                        <TableCell className="amount text-sm font-semibold text-foreground">
                          {formatMoney(item.revenue)}
                        </TableCell>
                        <TableCell className="amount text-sm text-text-secondary">
                          {formatMoney(item.estimatedCost)}
                        </TableCell>
                        <TableCell className="amount text-sm font-semibold text-success">
                          {formatMoney(item.grossMargin)}
                        </TableCell>
                        <TableCell className="amount text-sm text-foreground">
                          {item.marginPercent}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="rotacion" className="flex flex-col gap-4">
          <Card className="gap-3">
            <CardHeader>
              <CardTitle>Conciliación Kardex vs Saldo</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              {reconciliation.status === "ready" ? (
                reconciliation.data.discrepanciesCount === 0 ? (
                  <div className="flex items-center gap-3">
                    <Badge variant="success">
                      <CheckCircle2 aria-hidden="true" />
                      Cuadrado (0 diferencias)
                    </Badge>
                    <span className="text-sm text-text-secondary tabular-nums">
                      {reconciliation.data.checkedCount} saldos verificados
                      coinciden exactamente con la suma del kardex.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <Badge variant="danger">
                      <AlertCircle aria-hidden="true" />
                      {reconciliation.data.discrepanciesCount} discrepancias
                    </Badge>
                    <span className="text-sm text-danger">
                      Se detectaron diferencias entre saldo y kardex.
                    </span>
                  </div>
                )
              ) : reconciliation.status === "error" ? (
                <ErrorState
                  message={reconciliation.message}
                  onRetry={reloadAll}
                />
              ) : (
                <div className="h-6 w-64 rounded-sm bg-surface-muted" />
              )}
            </CardContent>
          </Card>

          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Productos sin rotación</CardTitle>
              {noRotation.status === "ready" && noRotation.data.length > 0 ? (
                <CardAction>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => {
                      downloadCsv(
                        `sin-rotacion-${noRotationDays}d.csv`,
                        [
                          "SKU",
                          "Producto",
                          "Variante",
                          "Almacén",
                          "Existencias",
                          "Valor inmovilizado",
                          "Última venta",
                        ],
                        noRotation.data.map((item) => [
                          item.variantSku,
                          item.productName,
                          item.variantName,
                          item.warehouseName,
                          item.quantity,
                          item.totalValue,
                          item.lastSaleAt ?? "Nunca",
                        ]),
                      )
                      toast.success(
                        "Reporte de productos sin rotación exportado a CSV.",
                      )
                    }}
                  >
                    <Download className="size-4" aria-hidden="true" />
                    Exportar CSV
                  </Button>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex min-w-44 max-w-56 flex-col gap-1.5">
                <Label htmlFor="rep-norot-days">Sin ventas en los últimos</Label>
                <Select
                  id="rep-norot-days"
                  value={String(noRotationDays)}
                  onChange={(e) => setNoRotationDays(Number(e.target.value))}
                >
                  <option value="15">15 días</option>
                  <option value="30">30 días</option>
                  <option value="60">60 días</option>
                  <option value="90">90 días</option>
                </Select>
              </div>

              {noRotation.status === "loading" ? (
                <div className="h-32 rounded-lg bg-surface-muted" />
              ) : noRotation.status === "error" ? (
                <ErrorState message={noRotation.message} onRetry={reloadAll} />
              ) : noRotation.data.length === 0 ? (
                <EmptyState
                  icon={PackageSearch}
                  title="Sin productos estancados"
                  description="Todas las variantes con existencias tuvieron ventas en el período."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto / Variante</TableHead>
                      <TableHead>Almacén</TableHead>
                      <TableHead className="text-right">Existencias</TableHead>
                      <TableHead className="text-right">Valor inmov.</TableHead>
                      <TableHead>Última venta</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {noRotation.data.map((item) => (
                      <TableRow key={`${item.warehouseId}-${item.variantId}`}>
                        <TableCell className="text-sm">
                          <div className="flex flex-col">
                            <span className="font-semibold text-foreground">
                              {item.productName}
                            </span>
                            <span className="text-xs leading-4 text-text-secondary">
                              <span className="font-mono">
                                {item.variantSku}
                              </span>{" "}
                              · {item.variantName}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-text-secondary">
                          {item.warehouseName}
                        </TableCell>
                        <TableCell className="amount text-sm text-foreground">
                          {formatQuantity(item.quantity, 3)}
                        </TableCell>
                        <TableCell className="amount text-sm font-semibold text-foreground">
                          {formatMoney(item.totalValue)}
                        </TableCell>
                        <TableCell className="text-sm text-text-secondary tabular-nums">
                          {item.lastSaleAt
                            ? formatDateTime(item.lastSaleAt)
                            : "Nunca"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="auditoria">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Bitácora de auditoría</CardTitle>
            </CardHeader>
            <CardContent>
              {auditLogs.status === "loading" ? (
                <div className="h-32 rounded-lg bg-surface-muted" />
              ) : auditLogs.status === "error" ? (
                <ErrorState message={auditLogs.message} onRetry={reloadAll} />
              ) : auditLogs.data.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="Sin eventos registrados"
                  description="Las anulaciones, devoluciones y acciones sensibles aparecerán aquí."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Usuario</TableHead>
                      <TableHead>Acción</TableHead>
                      <TableHead>Referencia</TableHead>
                      <TableHead>Detalle</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditLogs.data.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-sm text-text-secondary tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </TableCell>
                        <TableCell className="text-sm text-text-secondary">
                          {log.userEmail ?? "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant="neutral">
                            {ACTION_LABELS[log.action] ?? log.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-sm text-text-secondary">
                          {log.entityId ? shortId(log.entityId) : "—"}
                        </TableCell>
                        <TableCell className="text-sm text-foreground">
                          {log.summary}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
