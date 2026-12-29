"use client"

import { useCallback, useMemo, useState } from "react"
import { Coins } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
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
  getInventoryValuation,
  shortId,
  type StockValuationItem,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { formatMoney, formatQuantity } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { SearchField } from "@/components/pos/shared/search-field"

const SKELETON_ROWS = [0, 1, 2, 3]

/** Valorización de inventario por costo promedio ponderado (`GET /inventory/valuation`). */
export function InventoryValuation({
  warehouseId,
  warehouses,
  variantMap,
  reloadToken,
}: {
  warehouseId: string
  warehouses: readonly Warehouse[]
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  reloadToken: number
}) {
  const [search, setSearch] = useState("")
  const [localReload, setLocalReload] = useState(0)

  const loadValuation = useCallback(
    (signal: AbortSignal) =>
      getInventoryValuation(
        { warehouseId: warehouseId === "" ? undefined : warehouseId },
        signal,
      ),
    [warehouseId],
  )

  const valuation = useAsyncResource(
    `valuation|${warehouseId}|${reloadToken}|${localReload}`,
    loadValuation,
  )

  const warehouseMap = useMemo(() => {
    const map = new Map<string, Warehouse>()
    for (const item of warehouses) {
      map.set(item.id, item)
    }
    return map
  }, [warehouses])

  const filteredItems = useMemo<StockValuationItem[]>(() => {
    if (valuation.status !== "ready") {
      return []
    }
    const query = search.trim().toLowerCase()
    if (query === "") {
      return valuation.data.items
    }
    return valuation.data.items.filter((item) => {
      const variant = variantMap.get(item.variantId)
      const warehouse = warehouseMap.get(item.warehouseId)
      return (
        item.variantId.toLowerCase().includes(query) ||
        (variant?.variantSku.toLowerCase().includes(query) ?? false) ||
        (variant?.variantName.toLowerCase().includes(query) ?? false) ||
        (variant?.productName.toLowerCase().includes(query) ?? false) ||
        (warehouse?.name.toLowerCase().includes(query) ?? false) ||
        (warehouse?.code.toLowerCase().includes(query) ?? false)
      )
    })
  }, [valuation, search, variantMap, warehouseMap])

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
            Valor total del inventario
          </p>
          {valuation.status === "ready" ? (
            <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
              {formatMoney(valuation.data.totalValue)}
            </p>
          ) : (
            <div className="mt-2 h-7 w-32 rounded-sm bg-surface-muted" />
          )}
        </Card>

        <Card>
          <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
            Unidades en existencia
          </p>
          {valuation.status === "ready" ? (
            <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
              {formatQuantity(valuation.data.totalUnits, 3)}
            </p>
          ) : (
            <div className="mt-2 h-7 w-24 rounded-sm bg-surface-muted" />
          )}
        </Card>

        <Card>
          <p className="text-xs font-semibold tracking-wider text-text-secondary uppercase">
            Variantes con stock
          </p>
          {valuation.status === "ready" ? (
            <p className="mt-1 text-2xl leading-8 font-bold text-foreground tabular-nums">
              {valuation.data.totalVariants}
            </p>
          ) : (
            <div className="mt-2 h-7 w-16 rounded-sm bg-surface-muted" />
          )}
        </Card>
      </div>

      <Card className="gap-4">
        <CardHeader>
          <CardTitle>Valorización por costo promedio ponderado</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="max-w-[480px]">
            <SearchField
              id="inventory-valuation-search"
              label="Buscar en valorización"
              placeholder="Buscar por producto, SKU, variante o almacén"
              value={search}
              onChange={setSearch}
            />
          </div>

          {valuation.status === "loading" ? (
            <Table aria-busy="true">
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Producto / Variante</TableHead>
                  <TableHead>Almacén</TableHead>
                  <TableHead className="text-right">Existencias</TableHead>
                  <TableHead className="text-right">Costo prom.</TableHead>
                  <TableHead className="text-right">Valor total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SKELETON_ROWS.map((row) => (
                  <TableRow key={row}>
                    <TableCell>
                      <div className="h-4 w-24 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-4 w-48 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-4 w-28 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell className="amount">
                      <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell className="amount">
                      <div className="ml-auto h-4 w-20 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell className="amount">
                      <div className="ml-auto h-4 w-24 rounded-sm bg-surface-muted" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : valuation.status === "error" ? (
            <ErrorState
              message={valuation.message}
              onRetry={() => setLocalReload((current) => current + 1)}
            />
          ) : filteredItems.length === 0 ? (
            <EmptyState
              icon={Coins}
              title="Sin existencias para valorizar"
              description={
                search.trim() !== ""
                  ? "No hay variantes que coincidan con la búsqueda actual."
                  : "Registra entradas con costo unitario para calcular el costo promedio ponderado."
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
                  <TableHead className="text-right">Costo prom.</TableHead>
                  <TableHead className="text-right">Valor total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredItems.map((item) => {
                  const variant = variantMap.get(item.variantId)
                  const warehouse = warehouseMap.get(item.warehouseId)

                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-sm">
                        {variant?.variantSku ?? shortId(item.variantId)}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">
                            {variant?.productName ?? "Variante sin detalle"}
                          </span>
                          <span className="text-xs leading-4 text-text-secondary">
                            {variant
                              ? `${variant.variantName} · ${variant.unit}`
                              : item.variantId}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-text-secondary">
                        {warehouse ? warehouse.name : shortId(item.warehouseId)}
                      </TableCell>
                      <TableCell className="amount text-sm text-foreground">
                        {formatQuantity(item.quantity, 3)}
                      </TableCell>
                      <TableCell className="amount text-sm text-text-secondary">
                        {formatMoney(item.averageCost)}
                      </TableCell>
                      <TableCell className="amount text-sm font-semibold text-foreground">
                        {formatMoney(item.totalValue)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}

          {valuation.status === "ready" && filteredItems.length > 0 ? (
            <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border px-3 py-2">
              <p className="text-sm leading-5 text-text-secondary tabular-nums">
                Mostrando {filteredItems.length} de{" "}
                {valuation.data.items.length} variantes con stock
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
