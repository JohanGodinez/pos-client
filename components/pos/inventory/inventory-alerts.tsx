"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  PackageCheck,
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
  listStockAlerts,
  shortId,
  type StockAlert,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { formatQuantity } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { SearchField } from "@/components/pos/shared/search-field"

const SKELETON_ROWS = [0, 1, 2, 3]

/** Alertas de reposición de inventario (`GET /inventory/alerts`). */
export function InventoryAlerts({
  warehouseId,
  warehouses,
  variantMap,
  reloadToken,
  canWrite,
  onRequestAdjustment,
  onRequestMinStock,
}: {
  warehouseId: string
  warehouses: readonly Warehouse[]
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  reloadToken: number
  canWrite: boolean
  onRequestAdjustment: (target: {
    warehouseId: string
    variantId: string
  }) => void
  onRequestMinStock: (target?: {
    warehouseId: string
    variantId: string
    minStock: string
  }) => void
}) {
  const [search, setSearch] = useState("")
  const [localReload, setLocalReload] = useState(0)

  const loadAlerts = useCallback(
    (signal: AbortSignal) =>
      listStockAlerts(
        { warehouseId: warehouseId === "" ? undefined : warehouseId },
        signal,
      ),
    [warehouseId],
  )

  const alerts = useAsyncResource(
    `alerts|${warehouseId}|${reloadToken}|${localReload}`,
    loadAlerts,
  )

  const warehouseMap = useMemo(() => {
    const map = new Map<string, Warehouse>()
    for (const item of warehouses) {
      map.set(item.id, item)
    }
    return map
  }, [warehouses])

  const filteredItems = useMemo<StockAlert[]>(() => {
    if (alerts.status !== "ready") {
      return []
    }
    const query = search.trim().toLowerCase()
    if (query === "") {
      return alerts.data
    }

    return alerts.data.filter((alert) => {
      const variant = variantMap.get(alert.variantId)
      const warehouse = warehouseMap.get(alert.warehouseId)
      return (
        alert.variantId.toLowerCase().includes(query) ||
        (variant?.variantSku.toLowerCase().includes(query) ?? false) ||
        (variant?.variantName.toLowerCase().includes(query) ?? false) ||
        (variant?.productName.toLowerCase().includes(query) ?? false) ||
        (warehouse?.name.toLowerCase().includes(query) ?? false) ||
        (warehouse?.code.toLowerCase().includes(query) ?? false)
      )
    })
  }, [alerts, search, variantMap, warehouseMap])

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Alertas de reposición</CardTitle>
        {canWrite ? (
          <CardAction>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={warehouses.length === 0}
              onClick={() => onRequestMinStock()}
            >
              <Bell className="size-5" aria-hidden="true" />
              Configurar mínimo
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="max-w-[480px]">
          <SearchField
            id="inventory-alerts-search"
            label="Buscar en alertas"
            placeholder="Buscar por producto, SKU, variante o almacén"
            value={search}
            onChange={setSearch}
          />
        </div>

        {alerts.status === "loading" ? (
          <Table aria-busy="true">
            <TableHeader>
              <TableRow>
                <TableHead>Producto / Variante</TableHead>
                <TableHead>Almacén</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Existencias / Mínimo</TableHead>
                <TableHead className="text-right">Faltante</TableHead>
                {canWrite ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {SKELETON_ROWS.map((row) => (
                <TableRow key={row}>
                  <TableCell>
                    <div className="h-4 w-52 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-28 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-5 w-24 rounded-full bg-surface-muted" />
                  </TableCell>
                  <TableCell className="amount">
                    <div className="ml-auto h-4 w-24 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell className="amount">
                    <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                  </TableCell>
                  {canWrite ? (
                    <TableCell className="text-right">
                      <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : alerts.status === "error" ? (
          <ErrorState
            message={alerts.message}
            onRetry={() => setLocalReload((current) => current + 1)}
          />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={PackageCheck}
            title="Sin alertas activas"
            description={
              search.trim() !== ""
                ? "No hay alertas que coincidan con la búsqueda actual."
                : "Todas las existencias están por encima de su stock mínimo configurado."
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
                <TableHead>Producto / Variante</TableHead>
                <TableHead>Almacén</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Existencias / Mínimo</TableHead>
                <TableHead className="text-right">Faltante</TableHead>
                {canWrite ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.map((alert) => {
                const variant = variantMap.get(alert.variantId)
                const warehouse = warehouseMap.get(alert.warehouseId)
                const displayName = variant
                  ? `${variant.productName} · ${variant.variantName}`
                  : `Variante ${shortId(alert.variantId)}`

                return (
                  <TableRow key={alert.id}>
                    <TableCell className="text-sm">
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">
                          {variant?.productName ?? "Variante sin detalle"}
                        </span>
                        <span className="text-xs leading-4 text-text-secondary">
                          <span className="font-mono">
                            {variant?.variantSku ?? shortId(alert.variantId)}
                          </span>
                          {variant ? ` · ${variant.variantName}` : ""}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-text-secondary">
                      {warehouse ? warehouse.name : shortId(alert.warehouseId)}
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
                    <TableCell className="amount text-sm">
                      <span className="font-semibold text-foreground">
                        {formatQuantity(alert.quantity, 3)}
                      </span>
                      <span className="text-text-secondary">
                        {" / "}
                        {formatQuantity(alert.minStock, 3)}
                      </span>
                    </TableCell>
                    <TableCell className="amount text-sm font-semibold text-danger">
                      {formatQuantity(alert.deficit, 3)}
                    </TableCell>
                    {canWrite ? (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Configurar mínimo de ${displayName}`}
                            onClick={() =>
                              onRequestMinStock({
                                warehouseId: alert.warehouseId,
                                variantId: alert.variantId,
                                minStock: alert.minStock,
                              })
                            }
                          >
                            <Bell className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Registrar reposición de ${displayName}`}
                            onClick={() =>
                              onRequestAdjustment({
                                warehouseId: alert.warehouseId,
                                variantId: alert.variantId,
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

        {alerts.status === "ready" && filteredItems.length > 0 ? (
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border px-3 py-2">
            <p className="text-sm leading-5 text-text-secondary tabular-nums">
              Mostrando {filteredItems.length} de {alerts.data.length} alertas
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
