"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Boxes,
  Download,
  SlidersHorizontal,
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
  getDecimalSign,
  listBalances,
  shortId,
  type StockBalance,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { downloadCsv } from "@/lib/csv"
import { compareDecimals } from "@/lib/decimal"
import { formatDateTime, formatQuantity } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { SearchField } from "@/components/pos/shared/search-field"
import { useToast } from "@/components/pos/layout/toast-provider"

const SKELETON_ROWS = [0, 1, 2, 3, 4]

/** Tabla de saldos actuales de inventario (`GET /inventory/balances`). */
export function InventoryBalances({
  warehouseId,
  warehouses,
  variantMap,
  catalogWarning,
  onRetryCatalog,
  reloadToken,
  canWrite,
  onRequestAdjustment,
  onRequestMinStock,
}: {
  warehouseId: string
  warehouses: readonly Warehouse[]
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  catalogWarning: string | null
  onRetryCatalog: () => void
  reloadToken: number
  canWrite: boolean
  onRequestAdjustment: (target: {
    warehouseId: string
    variantId: string
  }) => void
  onRequestMinStock: (target: {
    warehouseId: string
    variantId: string
    minStock: string
  }) => void
}) {
  const toast = useToast()
  const [search, setSearch] = useState("")
  const [localReload, setLocalReload] = useState(0)

  const loadBalances = useCallback(
    (signal: AbortSignal) =>
      listBalances(
        {
          warehouseId: warehouseId === "" ? undefined : warehouseId,
        },
        signal,
      ),
    [warehouseId],
  )

  const balances = useAsyncResource(
    `${warehouseId}|${reloadToken}|${localReload}`,
    loadBalances,
  )

  const warehouseMap = useMemo(() => {
    const map = new Map<string, Warehouse>()
    for (const warehouse of warehouses) {
      map.set(warehouse.id, warehouse)
    }
    return map
  }, [warehouses])

  const filteredItems = useMemo<StockBalance[]>(() => {
    if (balances.status !== "ready") {
      return []
    }
    const query = search.trim().toLowerCase()
    if (query === "") {
      return balances.data
    }

    return balances.data.filter((balance) => {
      const variant = variantMap.get(balance.variantId)
      const warehouse = warehouseMap.get(balance.warehouseId)
      return (
        balance.variantId.toLowerCase().includes(query) ||
        (variant?.variantSku.toLowerCase().includes(query) ?? false) ||
        (variant?.variantName.toLowerCase().includes(query) ?? false) ||
        (variant?.productSku.toLowerCase().includes(query) ?? false) ||
        (variant?.productName.toLowerCase().includes(query) ?? false) ||
        (warehouse?.name.toLowerCase().includes(query) ?? false) ||
        (warehouse?.code.toLowerCase().includes(query) ?? false)
      )
    })
  }, [balances, search, variantMap, warehouseMap])

  function reload() {
    setLocalReload((current) => current + 1)
  }

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Saldos actuales</CardTitle>
        {balances.status === "ready" && filteredItems.length > 0 ? (
          <CardAction>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => {
                downloadCsv(
                  "inventario-saldos.csv",
                  [
                    "SKU",
                    "Producto",
                    "Variante",
                    "Almacén",
                    "Existencias",
                    "Stock mínimo",
                    "Costo promedio",
                    "Actualizado",
                  ],
                  filteredItems.map((item) => {
                    const variant = variantMap.get(item.variantId)
                    const warehouse = warehouseMap.get(item.warehouseId)
                    return [
                      variant?.variantSku ?? item.variantId,
                      variant?.productName ?? "",
                      variant?.variantName ?? "",
                      warehouse ? `${warehouse.name} (${warehouse.code})` : item.warehouseId,
                      item.quantity,
                      item.minStock,
                      item.averageCost,
                      item.updatedAt,
                    ]
                  }),
                )
                toast.success("Saldos de inventario exportados a CSV.")
              }}
            >
              <Download className="size-4" aria-hidden="true" />
              Exportar CSV
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="max-w-[480px]">
          <SearchField
            id="inventory-balances-search"
            label="Buscar en saldos"
            placeholder="Buscar por producto, SKU, variante o almacén"
            value={search}
            onChange={setSearch}
          />
        </div>

        {catalogWarning !== null ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning-border bg-warning-tint px-3 py-2 text-sm leading-5 text-warning"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              No se pudieron cargar los nombres del catálogo: {catalogWarning}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={onRetryCatalog}
            >
              Reintentar catálogo
            </Button>
          </div>
        ) : null}

        {balances.status === "loading" ? (
          <Table aria-busy="true">
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Producto / Variante</TableHead>
                <TableHead>Almacén</TableHead>
                <TableHead className="text-right">Existencias</TableHead>
                <TableHead>Actualizado</TableHead>
                {canWrite ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {SKELETON_ROWS.map((row) => (
                <TableRow key={row}>
                  <TableCell>
                    <div className="h-4 w-24 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-52 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-28 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell className="amount">
                    <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-32 rounded-sm bg-surface-muted" />
                  </TableCell>
                  {canWrite ? (
                    <TableCell className="text-right">
                      <div className="ml-auto h-4 w-10 rounded-sm bg-surface-muted" />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : balances.status === "error" ? (
          <ErrorState message={balances.message} onRetry={reload} />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="Sin saldos registrados"
            description={
              search.trim() !== ""
                ? "No hay existencias que coincidan con la búsqueda actual."
                : "Todavía no hay saldos registrados para la selección actual."
            }
            action={
              search.trim() !== "" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => setSearch("")}
                >
                  Limpiar búsqueda
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Producto / Variante</TableHead>
                <TableHead>Almacén</TableHead>
                <TableHead className="text-right">Existencias</TableHead>
                <TableHead>Actualizado</TableHead>
                {canWrite ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.map((balance) => {
                const variant = variantMap.get(balance.variantId)
                const warehouse = warehouseMap.get(balance.warehouseId)
                const sign = getDecimalSign(balance.quantity)
                const hasMinStock = compareDecimals(balance.minStock, "0") > 0
                const isLowStock =
                  sign === 1 &&
                  hasMinStock &&
                  compareDecimals(balance.quantity, balance.minStock) <= 0
                const displayName = variant
                  ? `${variant.productName} · ${variant.variantName}`
                  : `Variante ${shortId(balance.variantId)}`

                return (
                  <TableRow key={balance.id}>
                    <TableCell className="font-mono text-sm">
                      {variant?.variantSku ?? shortId(balance.variantId)}
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">
                          {variant?.productName ?? "Variante sin detalle"}
                        </span>
                        <span className="text-xs leading-4 text-text-secondary">
                          {variant
                            ? `${variant.variantName} · ${variant.unit}`
                            : balance.variantId}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-text-secondary">
                      {warehouse ? warehouse.name : shortId(balance.warehouseId)}
                    </TableCell>
                    <TableCell className="amount">
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center justify-end gap-2">
                          {sign === -1 ? (
                            <Badge variant="danger">
                              <AlertCircle aria-hidden="true" />
                              Negativo
                            </Badge>
                          ) : sign === 0 ? (
                            <Badge variant="danger">
                              <AlertCircle aria-hidden="true" />
                              Sin stock
                            </Badge>
                          ) : isLowStock ? (
                            <Badge variant="warning">
                              <AlertTriangle aria-hidden="true" />
                              Stock bajo
                            </Badge>
                          ) : null}
                          <span className="font-semibold text-foreground">
                            {formatQuantity(balance.quantity, 3)}
                          </span>
                        </div>
                        {hasMinStock ? (
                          <span className="text-xs leading-4 text-text-secondary tabular-nums">
                            Mín. {formatQuantity(balance.minStock, 3)}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-text-secondary tabular-nums">
                      {formatDateTime(balance.updatedAt)}
                    </TableCell>
                    {canWrite ? (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Configurar stock mínimo de ${displayName}`}
                            onClick={() =>
                              onRequestMinStock({
                                warehouseId: balance.warehouseId,
                                variantId: balance.variantId,
                                minStock: balance.minStock,
                              })
                            }
                          >
                            <Bell className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Ajustar existencias de ${displayName}`}
                            onClick={() =>
                              onRequestAdjustment({
                                warehouseId: balance.warehouseId,
                                variantId: balance.variantId,
                              })
                            }
                          >
                            <SlidersHorizontal
                              className="size-4"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}

        {balances.status === "ready" && filteredItems.length > 0 ? (
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border px-3 py-2">
            <p className="text-sm leading-5 text-text-secondary tabular-nums">
              Mostrando {filteredItems.length} de {balances.data.length} saldos
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
