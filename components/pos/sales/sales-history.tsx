"use client"

import { useCallback, useMemo, useState, type ReactNode } from "react"
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  CreditCard,
  Eye,
  ReceiptText,
  RefreshCw,
  Wallet,
} from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { FieldError } from "@/components/pos/shared/field-error"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"
import { SaleDetailDialog } from "@/components/pos/sales/sale-detail-dialog"
import { SaleRecordStatusBadge } from "@/components/pos/sales/sale-record-status-badge"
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
import { useAsyncResource } from "@/hooks/use-async-resource"
import {
  listWarehouses,
  loadVariantCatalog,
  shortId,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import {
  listSales,
  type PaymentMethod,
  type SalePaymentSummaryDto,
  type SaleStatus,
  type SaleSummaryDto,
} from "@/lib/api/sales"
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format"
import { cn } from "@/lib/utils"

type StatusFilter = "all" | SaleStatus

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "completed", label: "Completadas" },
  { value: "pending_review", label: "Pendientes" },
  { value: "voided", label: "Anuladas" },
]

const LIMIT_OPTIONS = [25, 50, 100, 200] as const
const SKELETON_ROWS = [0, 1, 2, 3, 4]

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  credit: "Crédito",
}

/**
 * Convierte una fecha `YYYY-MM-DD` del selector al inicio o fin exacto del día
 * en `America/Managua` (UTC-06:00 sin horario de verano) en formato ISO 8601
 * compatible con `listSalesQuerySchema`.
 */
function toManaguaBoundaryIso(date: string, boundary: "from" | "to"): string {
  return boundary === "from"
    ? `${date}T00:00:00.000-06:00`
    : `${date}T23:59:59.999-06:00`
}

function getPaymentMethodIcon(method: PaymentMethod): ReactNode {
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

function renderPaymentSummary(payments: readonly SalePaymentSummaryDto[]) {
  if (payments.length === 0) {
    return <span className="text-text-secondary">Sin pagos</span>
  }

  const uniqueMethods: PaymentMethod[] = []
  for (const item of payments) {
    if (!uniqueMethods.includes(item.method)) {
      uniqueMethods.push(item.method)
    }
  }

  if (uniqueMethods.length === 1) {
    const method = uniqueMethods[0]
    return (
      <span className="inline-flex items-center gap-2 text-foreground">
        {getPaymentMethodIcon(method)}
        {PAYMENT_METHOD_LABELS[method]}
      </span>
    )
  }

  const breakdown = uniqueMethods
    .map((method) => PAYMENT_METHOD_LABELS[method])
    .join(" · ")

  return (
    <div className="flex flex-col">
      <span className="inline-flex items-center gap-2 text-foreground">
        <Wallet className="size-4 text-text-muted" aria-hidden="true" />
        Mixto
      </span>
      <span className="text-xs leading-4 text-text-secondary">{breakdown}</span>
    </div>
  )
}

function formatLineSummary(sale: SaleSummaryDto): string {
  const count = formatQuantity(sale.lineCount)
  return sale.lineCount === 1 ? `${count} línea` : `${count} líneas`
}

/**
 * Pantalla operativa de historial de ventas y anulaciones (`/ventas`),
 * conectada a `GET /sales`, `GET /sales/:id` y `POST /sales/:id/void`.
 */
function SalesHistoryContent({
  canVoid,
  canReadWarehouses,
  canReadCatalog,
}: {
  canVoid: boolean
  canReadWarehouses: boolean
  canReadCatalog: boolean
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [warehouseId, setWarehouseId] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [limit, setLimit] = useState<number>(50)
  const [salesReload, setSalesReload] = useState(0)
  const [warehousesReload, setWarehousesReload] = useState(0)
  const [catalogReload, setCatalogReload] = useState(0)

  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null)
  const [detailSession, setDetailSession] = useState(0)

  const hasInvalidDateRange =
    fromDate !== "" && toDate !== "" && fromDate > toDate
  const hasActiveFilters =
    statusFilter !== "all" ||
    warehouseId !== "" ||
    fromDate !== "" ||
    toDate !== ""

  const fetchWarehouses = useCallback(
    (signal: AbortSignal) =>
      canReadWarehouses ? listWarehouses({}, signal) : Promise.resolve([]),
    [canReadWarehouses],
  )
  const warehouses = useAsyncResource(
    `sales-warehouses|${canReadWarehouses}|${warehousesReload}`,
    fetchWarehouses,
  )

  const fetchVariants = useCallback(
    (signal: AbortSignal) =>
      canReadCatalog ? loadVariantCatalog(signal) : Promise.resolve([]),
    [canReadCatalog],
  )
  const catalog = useAsyncResource(
    `sales-catalog|${canReadCatalog}|${catalogReload}`,
    fetchVariants,
  )

  const fetchSales = useCallback(
    (signal: AbortSignal) => {
      if (hasInvalidDateRange) {
        return Promise.resolve<SaleSummaryDto[]>([])
      }
      return listSales(
        {
          status: statusFilter === "all" ? undefined : statusFilter,
          warehouseId: warehouseId === "" ? undefined : warehouseId,
          from:
            fromDate === "" ? undefined : toManaguaBoundaryIso(fromDate, "from"),
          to: toDate === "" ? undefined : toManaguaBoundaryIso(toDate, "to"),
          limit,
        },
        signal,
      )
    },
    [hasInvalidDateRange, statusFilter, warehouseId, fromDate, toDate, limit],
  )
  const sales = useAsyncResource(
    `sales|${statusFilter}|${warehouseId}|${fromDate}|${toDate}|${limit}|${hasInvalidDateRange}|${salesReload}`,
    fetchSales,
  )

  const warehouseItems = useMemo(
    () => (warehouses.status === "ready" ? warehouses.data : []),
    [warehouses],
  )
  const warehouseMap = useMemo(() => {
    const map = new Map<string, Warehouse>()
    for (const warehouse of warehouseItems) {
      map.set(warehouse.id, warehouse)
    }
    return map
  }, [warehouseItems])

  const variantMap = useMemo(() => {
    const map = new Map<string, VariantCatalogEntry>()
    if (catalog.status === "ready") {
      for (const entry of catalog.data) {
        map.set(entry.variantId, entry)
      }
    }
    return map
  }, [catalog])

  function reloadSales() {
    setSalesReload((current) => current + 1)
  }

  function clearFilters() {
    setStatusFilter("all")
    setWarehouseId("")
    setFromDate("")
    setToDate("")
  }

  function openSaleDetail(saleId: string) {
    setSelectedSaleId(saleId)
    setDetailSession((current) => current + 1)
  }

  function handleDetailOpenChange(open: boolean) {
    if (!open) {
      setSelectedSaleId(null)
    }
  }

  function handleSaleVoided() {
    reloadSales()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl leading-7 font-semibold text-foreground">
          Ventas
        </h1>

        <Button
          type="button"
          variant="secondary"
          size="lg"
          disabled={sales.status === "loading" || hasInvalidDateRange}
          onClick={reloadSales}
        >
          <RefreshCw className="size-5" aria-hidden="true" />
          Recargar
        </Button>
      </div>

      <Card className="gap-4">
        <CardHeader>
          <CardTitle>Filtros</CardTitle>
          {hasActiveFilters ? (
            <CardAction>
              <Button
                type="button"
                variant="ghost"
                size="lg"
                onClick={clearFilters}
              >
                Limpiar filtros
              </Button>
            </CardAction>
          ) : null}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <span
              id="sales-status-filter-label"
              className="text-sm leading-5 font-semibold text-foreground"
            >
              Estado
            </span>
            <div
              role="group"
              aria-labelledby="sales-status-filter-label"
              className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-md bg-surface-muted p-1"
            >
              {STATUS_OPTIONS.map((option) => {
                const isActive = statusFilter === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setStatusFilter(option.value)}
                    className={cn(
                      "min-h-11 rounded-md px-4 text-sm leading-5 font-semibold whitespace-nowrap transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      isActive
                        ? "bg-surface text-foreground shadow-sm"
                        : "text-text-secondary hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-4">
            {canReadWarehouses ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor="sales-filter-warehouse">Almacén</Label>
                <Select
                  id="sales-filter-warehouse"
                  value={warehouseId}
                  disabled={warehouses.status === "loading"}
                  onChange={(event) => setWarehouseId(event.target.value)}
                >
                  <option value="">Todos los almacenes</option>
                  {warehouseItems.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name} ({warehouse.code})
                      {warehouse.active ? "" : " · Inactivo"}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              <Label htmlFor="sales-filter-from">Desde</Label>
              <Input
                id="sales-filter-from"
                type="date"
                value={fromDate}
                max={toDate || undefined}
                aria-invalid={hasInvalidDateRange}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="sales-filter-to">Hasta</Label>
              <Input
                id="sales-filter-to"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                aria-invalid={hasInvalidDateRange}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="sales-filter-limit">Límite</Label>
              <Select
                id="sales-filter-limit"
                value={String(limit)}
                onChange={(event) => setLimit(Number(event.target.value))}
              >
                {LIMIT_OPTIONS.map((option) => (
                  <option key={option} value={String(option)}>
                    Últimas {option}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {hasInvalidDateRange ? (
            <FieldError>
              La fecha inicial no puede ser posterior a la fecha final.
            </FieldError>
          ) : null}

          {canReadWarehouses && warehouses.status === "error" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-border bg-warning-tint p-3 text-sm text-warning">
              <p role="alert">
                No se pudieron cargar los almacenes: {warehouses.message}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => setWarehousesReload((current) => current + 1)}
              >
                Reintentar almacenes
              </Button>
            </div>
          ) : null}

          {canReadCatalog && catalog.status === "error" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-border bg-warning-tint p-3 text-sm text-warning">
              <p role="alert">
                No se pudieron cargar los nombres de productos del catálogo. El
                detalle mostrará identificadores cortos.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => setCatalogReload((current) => current + 1)}
              >
                Reintentar catálogo
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="gap-4">
        <CardHeader>
          <CardTitle>Historial de ventas</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {hasInvalidDateRange ? (
            <EmptyState
              icon={ReceiptText}
              title="Rango de fechas no válido"
              description="Corrige las fechas Desde y Hasta para consultar las ventas."
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    setFromDate("")
                    setToDate("")
                  }}
                >
                  Limpiar fechas
                </Button>
              }
            />
          ) : sales.status === "loading" ? (
            <Table aria-busy="true">
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha y folio</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Resumen</TableHead>
                  <TableHead>Pago</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SKELETON_ROWS.map((row) => (
                  <TableRow key={row}>
                    <TableCell>
                      <div className="h-4 w-36 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-6 w-24 rounded-full bg-surface-muted" />
                    </TableCell>
                    <TableCell className="amount">
                      <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-4 w-24 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell className="amount">
                      <div className="ml-auto h-4 w-20 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="ml-auto h-11 w-28 rounded-md bg-surface-muted" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : sales.status === "error" ? (
            <ErrorState message={sales.message} onRetry={reloadSales} />
          ) : sales.data.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title="Sin ventas registradas"
              description={
                hasActiveFilters
                  ? "No se encontraron ventas para los filtros seleccionados."
                  : "Todavía no hay ventas registradas en el sistema."
              }
              action={
                hasActiveFilters ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={clearFilters}
                  >
                    Limpiar filtros
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha y folio</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Resumen</TableHead>
                    <TableHead>Pago</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sales.data.map((sale) => {
                    const warehouse = warehouseMap.get(sale.warehouseId)
                    const isSelected = selectedSaleId === sale.id

                    return (
                      <TableRow
                        key={sale.id}
                        data-state={isSelected ? "selected" : undefined}
                      >
                        <TableCell
                          className={cn(
                            isSelected && "border-l-[3px] border-l-primary",
                          )}
                        >
                          <div className="flex flex-col py-1">
                            <span className="text-sm text-foreground tabular-nums">
                              {formatDateTime(sale.createdAt)}
                            </span>
                            <span className="text-xs leading-4 text-text-secondary">
                              <span className="font-mono">
                                {shortId(sale.id)}
                              </span>
                              {warehouseId === "" ? (
                                <>
                                  {" · "}
                                  {warehouse
                                    ? warehouse.name
                                    : shortId(sale.warehouseId)}
                                </>
                              ) : null}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1 py-1">
                            <SaleRecordStatusBadge status={sale.status} />
                            {sale.needsReview &&
                            sale.status !== "pending_review" ? (
                              <Badge variant="warning">
                                <AlertTriangle aria-hidden="true" />
                                Revisar
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="amount text-sm text-text-secondary tabular-nums">
                          {formatLineSummary(sale)}
                        </TableCell>
                        <TableCell className="text-sm">
                          {renderPaymentSummary(sale.payments)}
                        </TableCell>
                        <TableCell className="amount text-sm font-semibold text-foreground">
                          {formatMoney(sale.total)}
                        </TableCell>
                        <TableCell className="py-1 text-right">
                          <Button
                            type="button"
                            variant="secondary"
                            size="lg"
                            className="h-11 px-3 text-sm"
                            aria-label={`Ver detalle de venta ${shortId(sale.id)}`}
                            onClick={() => openSaleDetail(sale.id)}
                          >
                            <Eye className="size-4" aria-hidden="true" />
                            Detalle
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>

              <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2">
                <p className="text-sm leading-5 text-text-secondary tabular-nums">
                  {sales.data.length === 1
                    ? "Mostrando 1 venta"
                    : `Mostrando ${sales.data.length} ventas`}
                  {sales.data.length === limit
                    ? " · Límite alcanzado; ajusta los filtros o el límite para consultar más."
                    : ""}
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {selectedSaleId !== null ? (
        <SaleDetailDialog
          key={`${selectedSaleId}|${detailSession}`}
          saleId={selectedSaleId}
          open
          onOpenChange={handleDetailOpenChange}
          warehouseMap={warehouseMap}
          variantMap={variantMap}
          canVoid={canVoid}
          onSaleVoided={handleSaleVoided}
        />
      ) : null}
    </div>
  )
}

/**
 * Pantalla operativa de historial de ventas y anulaciones (`/ventas`).
 * Solo monta la vista (y llama a `GET /sales`) si la sesión posee `sales:read`.
 */
export function SalesHistory() {
  const { hasPermission, hasAnyPermission } = useAuth()

  if (!hasPermission("sales:read")) {
    return (
      <RestrictedAccess description="No tienes permisos para consultar el historial de ventas ni gestionar anulaciones." />
    )
  }

  return (
    <SalesHistoryContent
      canVoid={hasPermission("sales:void")}
      canReadWarehouses={hasAnyPermission([
        "inventory:read",
        "sales:create",
        "cash:read",
      ])}
      canReadCatalog={hasAnyPermission(["catalog:read", "sales:create"])}
    />
  )
}
