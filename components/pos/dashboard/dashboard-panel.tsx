"use client"

import { useCallback, useMemo, useState, type ReactNode } from "react"
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  Clock,
  CreditCard,
  PackageCheck,
  RefreshCw,
  ShoppingCart,
  Store,
  Wallet,
} from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { getNavIcon } from "@/components/pos/layout/nav-icons"
import { SaleRecordStatusBadge } from "@/components/pos/sales/sale-record-status-badge"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
import { getCurrentCashSession } from "@/lib/api/cash"
import {
  listStockAlerts,
  listWarehouses,
  loadVariantCatalog,
  shortId,
  type StockAlert,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import {
  listSales,
  type PaymentMethod,
  type SalePaymentSummaryDto,
  type SaleSummaryDto,
} from "@/lib/api/sales"
import { businessConfig } from "@/lib/config"
import { divideDecimalByInteger, sumDecimals } from "@/lib/decimal"
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format"
import { isNavItemVisible, navItems } from "@/lib/navigation"

const MAX_VISIBLE_STOCK_ALERTS = 8
const DAILY_SALES_LIMIT = 200
const RECENT_SALES_LIMIT = 8
const SKELETON_KPI_ITEMS = [0, 1, 2]
const SKELETON_ROWS = [0, 1, 2, 3]

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  credit: "Crédito",
}

interface DailySalesPayload {
  date: string
  sales: SaleSummaryDto[]
}

/** Obtiene la fecha `YYYY-MM-DD` actual en la zona horaria del negocio. */
function getTodayDateInTimeZone(timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())

  const part = (type: "year" | "month" | "day"): string =>
    parts.find((item) => item.type === type)?.value ?? ""

  return `${part("year")}-${part("month")}-${part("day")}`
}

/**
 * Convierte `YYYY-MM-DD` al inicio o fin exacto del día en `America/Managua`
 * (UTC-06:00 sin horario de verano) en formato ISO 8601.
 */
function toManaguaBoundaryIso(date: string, boundary: "from" | "to"): string {
  return boundary === "from"
    ? `${date}T00:00:00.000-06:00`
    : `${date}T23:59:59.999-06:00`
}

function formatIsoDateLabel(date: string): string {
  const parts = date.split("-")
  if (parts.length !== 3) {
    return date
  }
  const [year, month, day] = parts
  return `${day}/${month}/${year}`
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

function buildSalesStatusHint(
  voidedCount: number,
  pendingReviewCount: number,
): string {
  const parts: string[] = []
  if (voidedCount > 0) {
    parts.push(
      `${formatQuantity(voidedCount)} ${voidedCount === 1 ? "anulada" : "anuladas"}`,
    )
  }
  if (pendingReviewCount > 0) {
    parts.push(
      `${formatQuantity(pendingReviewCount)} ${pendingReviewCount === 1 ? "pendiente" : "pendientes"}`,
    )
  }
  return parts.length > 0 ? parts.join(" · ") : "Hoy sin anulaciones"
}

function KpiCardSkeleton() {
  return (
    <Card className="gap-2" aria-busy="true">
      <div className="h-4 w-28 rounded-sm bg-surface-muted" />
      <div className="ml-auto h-8 w-36 rounded-sm bg-surface-muted" />
      <div className="ml-auto h-3 w-24 rounded-sm bg-surface-muted" />
    </Card>
  )
}

function StockTableSkeleton() {
  return (
    <Table aria-busy="true">
      <TableHeader>
        <TableRow>
          <TableHead>SKU</TableHead>
          <TableHead>Producto</TableHead>
          <TableHead className="text-right">Stock</TableHead>
          <TableHead>Estado</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {SKELETON_ROWS.map((row) => (
          <TableRow key={row}>
            <TableCell>
              <div className="h-4 w-20 rounded-sm bg-surface-muted" />
            </TableCell>
            <TableCell>
              <div className="h-4 w-36 rounded-sm bg-surface-muted" />
            </TableCell>
            <TableCell className="amount">
              <div className="ml-auto h-4 w-12 rounded-sm bg-surface-muted" />
            </TableCell>
            <TableCell>
              <div className="h-5 w-20 rounded-full bg-surface-muted" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function CashSessionSkeleton() {
  return (
    <div
      className="flex flex-col gap-3"
      aria-busy="true"
      aria-label="Cargando estado del turno de caja"
    >
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="h-5 w-full rounded-sm bg-surface-muted" />
      ))}
      <div className="mt-2 h-12 w-40 rounded-md bg-surface-muted" />
    </div>
  )
}

/**
 * Panel principal (`/`) conectado a datos reales de `pos-api`:
 * ventas del día en `America/Managua`, turno actual de caja, últimas ventas
 * y alertas de existencias bajas o agotadas.
 */
export function DashboardPanel() {
  const { user, hasPermission } = useAuth()
  const canReadSales = hasPermission("sales:read")
  const canReadCash = hasPermission("cash:read")
  const canCreateCash = hasPermission("cash:create")
  const canReadInventory = hasPermission("inventory:read")
  const canReadCatalog = hasPermission("catalog:read")
  const canCreateSale = hasPermission("sales:create")
  const canAccessCash = canReadCash || canCreateSale
  const canReadWarehouses = canReadInventory || canCreateSale || canReadCash
  const canLoadAnyData =
    canReadWarehouses || canReadSales || canReadCash || canReadInventory

  const [selectedWarehouseId, setSelectedWarehouseId] = useState("")
  const [warehousesReload, setWarehousesReload] = useState(0)
  const [sessionReload, setSessionReload] = useState(0)
  const [todaySalesReload, setTodaySalesReload] = useState(0)
  const [recentSalesReload, setRecentSalesReload] = useState(0)
  const [balancesReload, setBalancesReload] = useState(0)
  const [catalogReload, setCatalogReload] = useState(0)

  const fetchWarehouses = useCallback(
    (signal: AbortSignal) =>
      canReadWarehouses
        ? listWarehouses({ active: true }, signal)
        : Promise.resolve([]),
    [canReadWarehouses],
  )
  const warehouses = useAsyncResource(
    `dashboard-warehouses|${canReadWarehouses}|${warehousesReload}`,
    fetchWarehouses,
  )

  const warehouseItems = useMemo<Warehouse[]>(
    () => (warehouses.status === "ready" ? warehouses.data : []),
    [warehouses],
  )

  const activeWarehouseId =
    selectedWarehouseId !== "" &&
    warehouseItems.some((item) => item.id === selectedWarehouseId)
      ? selectedWarehouseId
      : (warehouseItems[0]?.id ?? "")

  const activeWarehouse = useMemo(
    () => warehouseItems.find((item) => item.id === activeWarehouseId) ?? null,
    [warehouseItems, activeWarehouseId],
  )

  const isWarehousesReady = !canReadWarehouses || warehouses.status === "ready"
  const warehouseFilter = activeWarehouseId === "" ? undefined : activeWarehouseId

  const fetchSession = useCallback(
    (signal: AbortSignal) => {
      if (
        !isWarehousesReady ||
        !canReadCash ||
        !canReadWarehouses ||
        activeWarehouseId === ""
      ) {
        return Promise.resolve(null)
      }
      return getCurrentCashSession({ warehouseId: activeWarehouseId }, signal)
    },
    [isWarehousesReady, canReadCash, canReadWarehouses, activeWarehouseId],
  )
  const currentSession = useAsyncResource(
    `dashboard-cash|${isWarehousesReady}|${canReadCash}|${canReadWarehouses}|${activeWarehouseId}|${sessionReload}`,
    fetchSession,
  )

  const fetchTodaySales = useCallback(
    async (signal: AbortSignal): Promise<DailySalesPayload | null> => {
      if (!isWarehousesReady || !canReadSales) {
        return null
      }
      // Se calcula dentro del efecto de carga para compatibilidad con `cacheComponents`.
      const today = getTodayDateInTimeZone(businessConfig.timeZone)
      const sales = await listSales(
        {
          warehouseId: warehouseFilter,
          from: toManaguaBoundaryIso(today, "from"),
          to: toManaguaBoundaryIso(today, "to"),
          limit: DAILY_SALES_LIMIT,
        },
        signal,
      )
      return { date: today, sales }
    },
    [isWarehousesReady, canReadSales, warehouseFilter],
  )
  const todaySales = useAsyncResource(
    `dashboard-today-sales|${isWarehousesReady}|${canReadSales}|${activeWarehouseId}|${todaySalesReload}`,
    fetchTodaySales,
  )

  const fetchRecentSales = useCallback(
    (signal: AbortSignal): Promise<SaleSummaryDto[]> => {
      if (!isWarehousesReady || !canReadSales) {
        return Promise.resolve([])
      }
      return listSales(
        {
          warehouseId: warehouseFilter,
          limit: RECENT_SALES_LIMIT,
        },
        signal,
      )
    },
    [isWarehousesReady, canReadSales, warehouseFilter],
  )
  const recentSales = useAsyncResource(
    `dashboard-recent-sales|${isWarehousesReady}|${canReadSales}|${activeWarehouseId}|${recentSalesReload}`,
    fetchRecentSales,
  )

  const fetchAlerts = useCallback(
    (signal: AbortSignal): Promise<StockAlert[]> => {
      if (!isWarehousesReady || !canReadInventory || activeWarehouseId === "") {
        return Promise.resolve([])
      }
      return listStockAlerts({ warehouseId: activeWarehouseId }, signal)
    },
    [isWarehousesReady, canReadInventory, activeWarehouseId],
  )
  const alertsResource = useAsyncResource(
    `dashboard-alerts|${isWarehousesReady}|${canReadInventory}|${activeWarehouseId}|${balancesReload}`,
    fetchAlerts,
  )

  const fetchCatalog = useCallback(
    (signal: AbortSignal) =>
      canReadInventory && canReadCatalog
        ? loadVariantCatalog(signal)
        : Promise.resolve([]),
    [canReadInventory, canReadCatalog],
  )
  const catalog = useAsyncResource(
    `dashboard-catalog|${canReadInventory}|${canReadCatalog}|${catalogReload}`,
    fetchCatalog,
  )

  const variantMap = useMemo(() => {
    const map = new Map<string, VariantCatalogEntry>()
    if (catalog.status === "ready") {
      for (const entry of catalog.data) {
        map.set(entry.variantId, entry)
      }
    }
    return map
  }, [catalog])

  const dailySummary = useMemo(() => {
    if (todaySales.status !== "ready" || todaySales.data === null) {
      return null
    }
    const items = todaySales.data.sales
    const completed = items.filter((sale) => sale.status === "completed")
    const voidedCount = items.filter((sale) => sale.status === "voided").length
    const pendingReviewCount = items.filter(
      (sale) => sale.status === "pending_review",
    ).length
    const completedCount = completed.length
    const total =
      completedCount === 0
        ? "0.00"
        : sumDecimals(completed.map((sale) => sale.total))
    const averageTicket =
      completedCount === 0
        ? "0.00"
        : divideDecimalByInteger(total, completedCount)

    return {
      dateLabel: formatIsoDateLabel(todaySales.data.date),
      total,
      completedCount,
      averageTicket,
      voidedCount,
      pendingReviewCount,
      reachedLimit: items.length === DAILY_SALES_LIMIT,
    }
  }, [todaySales])

  const stockAlerts = useMemo(
    () => (alertsResource.status === "ready" ? alertsResource.data : []),
    [alertsResource],
  )

  const visibleStockAlerts = stockAlerts.slice(0, MAX_VISIBLE_STOCK_ALERTS)
  const isRefreshing =
    (canReadWarehouses && warehouses.status === "loading") ||
    (canReadCash && currentSession.status === "loading") ||
    (canReadSales && todaySales.status === "loading") ||
    (canReadSales && recentSales.status === "loading") ||
    (canReadInventory && alertsResource.status === "loading")

  function reloadAll() {
    if (canReadWarehouses) {
      setWarehousesReload((current) => current + 1)
    }
    if (canReadCash) {
      setSessionReload((current) => current + 1)
    }
    if (canReadSales) {
      setTodaySalesReload((current) => current + 1)
      setRecentSalesReload((current) => current + 1)
    }
    if (canReadInventory) {
      setBalancesReload((current) => current + 1)
    }
    if (canReadInventory && canReadCatalog) {
      setCatalogReload((current) => current + 1)
    }
  }

  const cashKpiValue = (() => {
    if (!canReadCash) {
      return "—"
    }
    if (warehouses.status === "ready" && activeWarehouseId === "") {
      return "—"
    }
    if (currentSession.status !== "ready") {
      return "—"
    }
    return currentSession.data !== null
      ? formatMoney(currentSession.data.expectedAmount)
      : "—"
  })()

  const cashKpiHint = (() => {
    if (!canReadCash) {
      return "Sin acceso a caja"
    }
    if (warehouses.status === "ready" && activeWarehouseId === "") {
      return "Sin almacén activo"
    }
    if (currentSession.status === "error") {
      return "Error al consultar turno"
    }
    if (currentSession.status !== "ready") {
      return "Consultando turno"
    }
    return currentSession.data !== null
      ? `Fondo inicial: ${formatMoney(currentSession.data.openingAmount)}`
      : "Sin turno abierto"
  })()

  const showKpis = canReadSales || canReadCash
  const showMiddleGrid = canReadCash || canReadInventory

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl leading-7 font-semibold text-foreground">
            Panel
          </h1>
          {canReadWarehouses &&
          activeWarehouse !== null &&
          warehouseItems.length === 1 ? (
            <p className="text-sm leading-5 text-text-secondary">
              Almacén activo: {activeWarehouse.name} ({activeWarehouse.code})
            </p>
          ) : null}
        </div>

        {canLoadAnyData ? (
          <div className="flex flex-wrap items-end gap-4">
            {canReadWarehouses && warehouseItems.length > 1 ? (
              <div className="flex min-w-60 flex-col gap-2">
                <Label htmlFor="dashboard-warehouse-select">Almacén</Label>
                <Select
                  id="dashboard-warehouse-select"
                  value={activeWarehouseId}
                  onChange={(event) =>
                    setSelectedWarehouseId(event.target.value)
                  }
                >
                  {warehouseItems.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.name} ({warehouse.code})
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}

            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isRefreshing}
              onClick={reloadAll}
            >
              <RefreshCw className="size-5" aria-hidden="true" />
              Actualizar
            </Button>
          </div>
        ) : null}
      </div>

      {canReadWarehouses && warehouses.status === "error" ? (
        <Card>
          <ErrorState
            message={warehouses.message}
            onRetry={() => setWarehousesReload((current) => current + 1)}
          />
        </Card>
      ) : (
        <>
          {showKpis ? (
            <section aria-label="Indicadores del día">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {canReadSales ? (
                  (canReadWarehouses && warehouses.status === "loading") ||
                  todaySales.status === "loading" ? (
                    SKELETON_KPI_ITEMS.map((item) => (
                      <KpiCardSkeleton key={item} />
                    ))
                  ) : todaySales.status === "error" ? (
                    <Card className="sm:col-span-2 xl:col-span-3">
                      <ErrorState
                        message={todaySales.message}
                        onRetry={() =>
                          setTodaySalesReload((current) => current + 1)
                        }
                      />
                    </Card>
                  ) : dailySummary !== null ? (
                    <>
                      <Card className="gap-1">
                        <p className="text-sm leading-5 text-text-secondary">
                          Ventas del día
                        </p>
                        <p className="amount text-2xl leading-8 font-bold text-foreground">
                          {formatMoney(dailySummary.total)}
                        </p>
                        <p className="text-right text-xs leading-4 text-text-muted tabular-nums">
                          {dailySummary.completedCount === 0
                            ? `Sin ventas hoy (${dailySummary.dateLabel})`
                            : dailySummary.reachedLimit
                              ? `${dailySummary.dateLabel} · máx. ${DAILY_SALES_LIMIT} ventas`
                              : `${dailySummary.dateLabel} · America/Managua`}
                        </p>
                      </Card>

                      <Card className="gap-1">
                        <p className="text-sm leading-5 text-text-secondary">
                          Ventas completadas
                        </p>
                        <p className="amount text-2xl leading-8 font-bold text-foreground">
                          {formatQuantity(dailySummary.completedCount)}
                        </p>
                        <p className="text-right text-xs leading-4 text-text-muted tabular-nums">
                          {buildSalesStatusHint(
                            dailySummary.voidedCount,
                            dailySummary.pendingReviewCount,
                          )}
                        </p>
                      </Card>

                      <Card className="gap-1">
                        <p className="text-sm leading-5 text-text-secondary">
                          Ticket promedio
                        </p>
                        <p className="amount text-2xl leading-8 font-bold text-foreground">
                          {formatMoney(dailySummary.averageTicket)}
                        </p>
                        <p className="text-right text-xs leading-4 text-text-muted">
                          {dailySummary.completedCount === 0
                            ? "Sin ventas completadas hoy"
                            : "Solo ventas completadas"}
                        </p>
                      </Card>
                    </>
                  ) : null
                ) : null}

                {canReadCash ? (
                  (canReadWarehouses && warehouses.status === "loading") ||
                  (activeWarehouseId !== "" &&
                    currentSession.status === "loading") ? (
                    <KpiCardSkeleton />
                  ) : (
                    <Card className="gap-1">
                      <p className="text-sm leading-5 text-text-secondary">
                        Efectivo esperado en caja
                      </p>
                      <p className="amount text-2xl leading-8 font-bold text-foreground">
                        {cashKpiValue}
                      </p>
                      <p className="text-right text-xs leading-4 text-text-muted tabular-nums">
                        {cashKpiHint}
                      </p>
                    </Card>
                  )
                ) : null}
              </div>
            </section>
          ) : null}

          {showMiddleGrid ? (
            <div
              className={
                canReadCash && canReadInventory
                  ? "grid gap-4 lg:grid-cols-2"
                  : "grid gap-4"
              }
            >
              {canReadCash ? (
                <section aria-labelledby="caja-title">
                  <Card className="h-full">
                    <CardHeader>
                      <CardTitle id="caja-title">Turno de caja</CardTitle>
                      {warehouses.status === "ready" &&
                      activeWarehouseId !== "" &&
                      currentSession.status === "ready" ? (
                        <CardAction>
                          {currentSession.data !== null ? (
                            <Badge variant="success">
                              <Clock aria-hidden="true" />
                              Abierta
                            </Badge>
                          ) : (
                            <Badge variant="neutral">
                              <Clock aria-hidden="true" />
                              Cerrada
                            </Badge>
                          )}
                        </CardAction>
                      ) : null}
                    </CardHeader>

                    <CardContent className="flex flex-1 flex-col justify-between gap-4">
                      {warehouses.status === "loading" ? (
                        <CashSessionSkeleton />
                      ) : activeWarehouseId === "" ? (
                        <EmptyState
                          icon={Store}
                          title="Sin almacenes activos"
                          description="No hay almacenes activos para abrir o consultar un turno de caja."
                          action={
                            canReadInventory ? (
                              <a
                                href="/inventario"
                                className={buttonVariants({
                                  variant: "secondary",
                                  size: "lg",
                                })}
                              >
                                Ver inventario
                              </a>
                            ) : undefined
                          }
                        />
                      ) : currentSession.status === "loading" ? (
                        <CashSessionSkeleton />
                      ) : currentSession.status === "error" ? (
                        <ErrorState
                          message={currentSession.message}
                          onRetry={() =>
                            setSessionReload((current) => current + 1)
                          }
                        />
                      ) : currentSession.data !== null ? (
                        <>
                          <dl className="flex flex-col gap-3">
                            <div className="flex items-baseline justify-between gap-4">
                              <dt className="text-sm leading-5 text-text-secondary">
                                Almacén
                              </dt>
                              <dd className="text-sm leading-5 text-foreground">
                                {activeWarehouse
                                  ? `${activeWarehouse.name} (${activeWarehouse.code})`
                                  : shortId(currentSession.data.warehouseId)}
                              </dd>
                            </div>
                            <div className="flex items-baseline justify-between gap-4">
                              <dt className="text-sm leading-5 text-text-secondary">
                                Apertura
                              </dt>
                              <dd className="text-sm leading-5 text-foreground tabular-nums">
                                {formatDateTime(currentSession.data.openedAt)}
                              </dd>
                            </div>
                            <div className="flex items-baseline justify-between gap-4">
                              <dt className="text-sm leading-5 text-text-secondary">
                                Fondo inicial
                              </dt>
                              <dd className="amount text-sm leading-5 font-semibold text-foreground">
                                {formatMoney(currentSession.data.openingAmount)}
                              </dd>
                            </div>
                            <div className="flex items-baseline justify-between gap-4">
                              <dt className="text-sm leading-5 text-text-secondary">
                                Efectivo esperado
                              </dt>
                              <dd className="amount text-sm leading-5 font-semibold text-foreground">
                                {formatMoney(
                                  currentSession.data.expectedAmount,
                                )}
                              </dd>
                            </div>
                          </dl>

                          {canAccessCash ? (
                            <div>
                              <a
                                href="/caja"
                                className={buttonVariants({
                                  variant: "primary",
                                  size: "lg",
                                })}
                              >
                                <ShoppingCart
                                  className="size-5"
                                  aria-hidden="true"
                                />
                                Ir a caja
                              </a>
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <EmptyState
                          icon={Wallet}
                          title="No hay turno abierto"
                          description={
                            activeWarehouse
                              ? `Abre un turno en ${activeWarehouse.name} para comenzar a cobrar.`
                              : "Abre un turno para comenzar a registrar ventas."
                          }
                          action={
                            canCreateCash ? (
                              <a
                                href="/caja"
                                className={buttonVariants({
                                  variant: "primary",
                                  size: "lg",
                                })}
                              >
                                Abrir turno en caja
                                <ArrowRight
                                  className="size-5"
                                  aria-hidden="true"
                                />
                              </a>
                            ) : (
                              <a
                                href="/caja"
                                className={buttonVariants({
                                  variant: "secondary",
                                  size: "lg",
                                })}
                              >
                                Ver caja
                              </a>
                            )
                          }
                        />
                      )}
                    </CardContent>
                  </Card>
                </section>
              ) : null}

              {canReadInventory ? (
                <section aria-labelledby="stock-title">
                  <Card className="h-full">
                    <CardHeader>
                      <CardTitle id="stock-title">
                        Alertas de inventario
                      </CardTitle>
                      <CardAction>
                        <a
                          href="/inventario"
                          className={buttonVariants({
                            variant: "secondary",
                            size: "lg",
                          })}
                        >
                          Ver inventario
                        </a>
                      </CardAction>
                    </CardHeader>

                    <CardContent className="flex flex-col gap-3">
                      {canReadCatalog && catalog.status === "error" ? (
                        <div
                          role="alert"
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning-border bg-warning-tint px-3 py-2 text-sm leading-5 text-warning"
                        >
                          <span className="flex items-center gap-2">
                            <AlertTriangle
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            No se pudieron cargar los nombres del catálogo:{" "}
                            {catalog.message}
                          </span>
                          <Button
                            type="button"
                            variant="secondary"
                            size="lg"
                            onClick={() =>
                              setCatalogReload((current) => current + 1)
                            }
                          >
                            Reintentar catálogo
                          </Button>
                        </div>
                      ) : null}

                      {warehouses.status === "loading" ? (
                        <StockTableSkeleton />
                      ) : activeWarehouseId === "" ? (
                        <EmptyState
                          icon={Store}
                          title="Sin almacenes activos"
                          description="Activa o registra un almacén para revisar sus existencias."
                        />
                      ) : alertsResource.status === "loading" ? (
                        <StockTableSkeleton />
                      ) : alertsResource.status === "error" ? (
                        <ErrorState
                          message={alertsResource.message}
                          onRetry={() =>
                            setBalancesReload((current) => current + 1)
                          }
                        />
                      ) : stockAlerts.length === 0 ? (
                        <EmptyState
                          icon={PackageCheck}
                          title="Todo el stock está saludable"
                          description="No hay productos agotados ni por debajo de su stock mínimo."
                        />
                      ) : (
                        <>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>SKU</TableHead>
                                <TableHead>Producto</TableHead>
                                <TableHead className="text-right">
                                  Stock / Mín.
                                </TableHead>
                                <TableHead>Estado</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {visibleStockAlerts.map((alert) => {
                                const variant = variantMap.get(alert.variantId)

                                return (
                                  <TableRow key={alert.id}>
                                    <TableCell className="font-mono text-sm">
                                      {variant?.variantSku ??
                                        shortId(alert.variantId)}
                                    </TableCell>
                                    <TableCell className="text-sm">
                                      <div className="flex flex-col">
                                        <span className="font-semibold text-foreground">
                                          {variant?.productName ??
                                            "Variante sin detalle"}
                                        </span>
                                        <span className="text-xs leading-4 text-text-secondary">
                                          {variant
                                            ? `${variant.variantName} · ${variant.unit}`
                                            : shortId(alert.variantId)}
                                        </span>
                                      </div>
                                    </TableCell>
                                    <TableCell className="amount text-sm">
                                      <span className="font-semibold text-foreground">
                                        {formatQuantity(alert.quantity, 3)}
                                      </span>
                                      <span className="text-text-secondary">
                                        {" / "}
                                        {formatQuantity(alert.minStock, 3)}
                                      </span>
                                    </TableCell>
                                    <TableCell>
                                      {alert.status === "negative" ? (
                                        <Badge variant="danger">
                                          <AlertCircle aria-hidden="true" />
                                          Negativo
                                        </Badge>
                                      ) : alert.status === "out_of_stock" ? (
                                        <Badge variant="danger">
                                          <AlertCircle aria-hidden="true" />
                                          Sin stock
                                        </Badge>
                                      ) : (
                                        <Badge variant="warning">
                                          <AlertTriangle aria-hidden="true" />
                                          Stock bajo
                                        </Badge>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                )
                              })}
                            </TableBody>
                          </Table>

                          {stockAlerts.length > MAX_VISIBLE_STOCK_ALERTS ? (
                            <p className="text-xs leading-4 text-text-secondary tabular-nums">
                              Mostrando {visibleStockAlerts.length} de{" "}
                              {stockAlerts.length} productos con stock bajo o
                              agotado.
                            </p>
                          ) : null}
                        </>
                      )}
                    </CardContent>
                  </Card>
                </section>
              ) : null}
            </div>
          ) : null}

          {canReadSales ? (
            <section aria-labelledby="ventas-title">
              <Card>
                <CardHeader>
                  <CardTitle id="ventas-title">Últimas ventas</CardTitle>
                  <CardAction>
                    <a
                      href="/ventas"
                      className={buttonVariants({
                        variant: "secondary",
                        size: "lg",
                      })}
                    >
                      Ver ventas
                    </a>
                  </CardAction>
                </CardHeader>

                <CardContent>
                  {(canReadWarehouses && warehouses.status === "loading") ||
                  recentSales.status === "loading" ? (
                    <Table aria-busy="true">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Folio</TableHead>
                          <TableHead>Fecha y hora</TableHead>
                          <TableHead className="text-right">Líneas</TableHead>
                          <TableHead>Pago</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead>Estado</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {SKELETON_ROWS.map((row) => (
                          <TableRow key={row}>
                            <TableCell>
                              <div className="h-4 w-20 rounded-sm bg-surface-muted" />
                            </TableCell>
                            <TableCell>
                              <div className="h-4 w-32 rounded-sm bg-surface-muted" />
                            </TableCell>
                            <TableCell className="amount">
                              <div className="ml-auto h-4 w-10 rounded-sm bg-surface-muted" />
                            </TableCell>
                            <TableCell>
                              <div className="h-4 w-24 rounded-sm bg-surface-muted" />
                            </TableCell>
                            <TableCell className="amount">
                              <div className="ml-auto h-4 w-20 rounded-sm bg-surface-muted" />
                            </TableCell>
                            <TableCell>
                              <div className="h-5 w-24 rounded-full bg-surface-muted" />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : recentSales.status === "error" ? (
                    <ErrorState
                      message={recentSales.message}
                      onRetry={() =>
                        setRecentSalesReload((current) => current + 1)
                      }
                    />
                  ) : recentSales.data.length === 0 ? (
                    <EmptyState
                      icon={ShoppingCart}
                      title="Sin ventas registradas"
                      description="Las ventas registradas en este almacén aparecerán aquí."
                      action={
                        canCreateSale ? (
                          <a
                            href="/caja"
                            className={buttonVariants({
                              variant: "secondary",
                              size: "lg",
                            })}
                          >
                            Ir a caja
                          </a>
                        ) : undefined
                      }
                    />
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Folio</TableHead>
                          <TableHead>Fecha y hora</TableHead>
                          <TableHead className="text-right">Líneas</TableHead>
                          <TableHead>Pago</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead>Estado</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {recentSales.data.map((sale) => (
                          <TableRow key={sale.id}>
                            <TableCell className="font-mono text-sm">
                              {shortId(sale.id)}
                            </TableCell>
                            <TableCell className="text-sm tabular-nums">
                              {formatDateTime(sale.createdAt)}
                            </TableCell>
                            <TableCell className="amount">
                              {formatQuantity(sale.lineCount)}
                            </TableCell>
                            <TableCell className="text-sm">
                              {renderPaymentSummary(sale.payments)}
                            </TableCell>
                            <TableCell className="amount font-semibold">
                              {formatMoney(sale.total)}
                            </TableCell>
                            <TableCell>
                              <SaleRecordStatusBadge status={sale.status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </section>
          ) : null}
        </>
      )}

      <section aria-labelledby="accesos-title" className="flex flex-col gap-3">
        <h2
          id="accesos-title"
          className="text-base leading-6 font-semibold text-foreground"
        >
          Accesos rápidos
        </h2>
        <div className="flex flex-wrap gap-2">
          {navItems
            .filter(
              (item) =>
                item.id !== "panel" &&
                isNavItemVisible(item, user?.permissions ?? []),
            )
            .map((item) => {
              const Icon = getNavIcon(item.icon)

              return (
                <a
                  key={item.id}
                  href={item.href}
                  className={buttonVariants({
                    variant: "secondary",
                    size: "lg",
                  })}
                >
                  {Icon ? <Icon className="size-5" aria-hidden="true" /> : null}
                  {item.label}
                </a>
              )
            })}
        </div>
      </section>
    </div>
  )
}
