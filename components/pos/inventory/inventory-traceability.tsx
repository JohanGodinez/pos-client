"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  AlertTriangle,
  Barcode,
  CalendarClock,
  CheckCircle2,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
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
import {
  listLots,
  listSerials,
  shortId,
  type StockSerialStatus,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { formatDateTime, formatQuantity } from "@/lib/format"
import { cn } from "@/lib/utils"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { SearchField } from "@/components/pos/shared/search-field"

const SKELETON_ROWS = [0, 1, 2, 3]

function formatShortDate(iso: string | null): string {
  if (!iso) return "Sin vencimiento"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const day = String(date.getUTCDate()).padStart(2, "0")
  const month = String(date.getUTCMonth() + 1).padStart(2, "0")
  const year = date.getUTCFullYear()
  return `${day}/${month}/${year}`
}

/** Trazabilidad de lotes (FEFO) y números de serie (`GET /inventory/lots`, `GET /inventory/serials`). */
export function InventoryTraceability({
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
  const [mode, setMode] = useState<"lots" | "serials">("lots")
  const [lotFilter, setLotFilter] = useState<"available" | "expiring" | "all">(
    "available",
  )
  const [serialStatus, setSerialStatus] = useState<"" | StockSerialStatus>(
    "available",
  )
  const [serialSearch, setSerialSearch] = useState("")
  const [localReload, setLocalReload] = useState(0)

  const warehouseMap = useMemo(() => {
    const map = new Map<string, Warehouse>()
    for (const item of warehouses) {
      map.set(item.id, item)
    }
    return map
  }, [warehouses])

  const loadLots = useCallback(
    (signal: AbortSignal) => {
      if (mode !== "lots") return Promise.resolve([])
      return listLots(
        {
          warehouseId: warehouseId === "" ? undefined : warehouseId,
          onlyAvailable: lotFilter !== "all" ? true : undefined,
          expiringWithinDays: lotFilter === "expiring" ? 30 : undefined,
        },
        signal,
      )
    },
    [mode, warehouseId, lotFilter],
  )

  const lots = useAsyncResource(
    `lots|${mode}|${warehouseId}|${lotFilter}|${reloadToken}|${localReload}`,
    loadLots,
  )

  const loadSerials = useCallback(
    (signal: AbortSignal) => {
      if (mode !== "serials") return Promise.resolve([])
      return listSerials(
        {
          warehouseId: warehouseId === "" ? undefined : warehouseId,
          status: serialStatus === "" ? undefined : serialStatus,
          search: serialSearch.trim() !== "" ? serialSearch.trim() : undefined,
          limit: 100,
        },
        signal,
      )
    },
    [mode, warehouseId, serialStatus, serialSearch],
  )

  const serials = useAsyncResource(
    `serials|${mode}|${warehouseId}|${serialStatus}|${serialSearch.trim()}|${reloadToken}|${localReload}`,
    loadSerials,
  )

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Lotes (FEFO) y números de serie</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div
            role="tablist"
            aria-label="Tipo de trazabilidad"
            className="inline-flex rounded-md bg-surface-muted p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "lots"}
              onClick={() => setMode("lots")}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-sm px-4 text-sm font-semibold transition-colors",
                mode === "lots"
                  ? "bg-surface text-foreground shadow-sm"
                  : "text-text-secondary hover:text-foreground",
              )}
            >
              <CalendarClock className="size-4" aria-hidden="true" />
              Lotes y vencimientos
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "serials"}
              onClick={() => setMode("serials")}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-sm px-4 text-sm font-semibold transition-colors",
                mode === "serials"
                  ? "bg-surface text-foreground shadow-sm"
                  : "text-text-secondary hover:text-foreground",
              )}
            >
              <Barcode className="size-4" aria-hidden="true" />
              Números de serie
            </button>
          </div>

          {mode === "lots" ? (
            <div className="flex min-w-52 flex-col gap-1.5">
              <Label htmlFor="inventory-lots-filter">Mostrar lotes</Label>
              <Select
                id="inventory-lots-filter"
                value={lotFilter}
                onChange={(event) =>
                  setLotFilter(
                    event.target.value as "available" | "expiring" | "all",
                  )
                }
              >
                <option value="available">Solo con stock</option>
                <option value="expiring">Vencidos o próximos (30 días)</option>
                <option value="all">Todos los lotes</option>
              </Select>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-4">
              <div className="min-w-60">
                <SearchField
                  id="inventory-serials-search"
                  label="Buscar serie"
                  placeholder="Número de serie exacto o parcial"
                  value={serialSearch}
                  onChange={setSerialSearch}
                />
              </div>
              <div className="flex min-w-44 flex-col gap-1.5">
                <Label htmlFor="inventory-serials-status">Estado</Label>
                <Select
                  id="inventory-serials-status"
                  value={serialStatus}
                  onChange={(event) =>
                    setSerialStatus(
                      event.target.value as "" | StockSerialStatus,
                    )
                  }
                >
                  <option value="">Todos</option>
                  <option value="available">Disponibles</option>
                  <option value="sold">Vendidos</option>
                  <option value="adjusted_out">Baja / ajuste</option>
                </Select>
              </div>
            </div>
          )}
        </div>

        {mode === "lots" ? (
          lots.status === "loading" ? (
            <Table aria-busy="true">
              <TableHeader>
                <TableRow>
                  <TableHead>Lote</TableHead>
                  <TableHead>Producto / Variante</TableHead>
                  <TableHead>Almacén</TableHead>
                  <TableHead>Vencimiento</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Existencias</TableHead>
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
                    <TableCell>
                      <div className="h-4 w-24 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-5 w-20 rounded-full bg-surface-muted" />
                    </TableCell>
                    <TableCell className="amount">
                      <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : lots.status === "error" ? (
            <ErrorState
              message={lots.message}
              onRetry={() => setLocalReload((current) => current + 1)}
            />
          ) : lots.data.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Sin lotes registrados"
              description="Activa el control por lotes en un producto del catálogo y registra una entrada con número de lote."
              action={
                lotFilter !== "all" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => setLotFilter("all")}
                  >
                    Ver todos los lotes
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lote</TableHead>
                  <TableHead>Producto / Variante</TableHead>
                  <TableHead>Almacén</TableHead>
                  <TableHead>Vencimiento</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Existencias</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lots.data.map((lot) => {
                  const variant = variantMap.get(lot.variantId)
                  const warehouse = warehouseMap.get(lot.warehouseId)
                  return (
                    <TableRow key={lot.id}>
                      <TableCell className="font-mono text-sm font-semibold text-foreground">
                        {lot.lotNumber}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">
                            {variant?.productName ?? "Variante sin detalle"}
                          </span>
                          <span className="text-xs leading-4 text-text-secondary">
                            <span className="font-mono">
                              {variant?.variantSku ?? shortId(lot.variantId)}
                            </span>
                            {variant ? ` · ${variant.variantName}` : ""}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-text-secondary">
                        {warehouse ? warehouse.name : shortId(lot.warehouseId)}
                      </TableCell>
                      <TableCell className="text-sm text-text-secondary tabular-nums">
                        {formatShortDate(lot.expiresAt)}
                      </TableCell>
                      <TableCell>
                        {lot.expiryStatus === "expired" ? (
                          <Badge variant="danger">
                            <AlertCircle aria-hidden="true" />
                            Vencido
                          </Badge>
                        ) : lot.expiryStatus === "expiring_soon" ? (
                          <Badge variant="warning">
                            <AlertTriangle aria-hidden="true" />
                            Por vencer
                          </Badge>
                        ) : lot.expiryStatus === "ok" ? (
                          <Badge variant="success">
                            <CheckCircle2 aria-hidden="true" />
                            Vigente
                          </Badge>
                        ) : (
                          <Badge variant="neutral">Sin fecha</Badge>
                        )}
                      </TableCell>
                      <TableCell className="amount text-sm font-semibold text-foreground">
                        {formatQuantity(lot.quantity, 3)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )
        ) : serials.status === "loading" ? (
          <Table aria-busy="true">
            <TableHeader>
              <TableRow>
                <TableHead>Número de serie</TableHead>
                <TableHead>Producto / Variante</TableHead>
                <TableHead>Almacén</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Actualizado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {SKELETON_ROWS.map((row) => (
                <TableRow key={row}>
                  <TableCell>
                    <div className="h-4 w-32 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-48 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-28 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-5 w-20 rounded-full bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-32 rounded-sm bg-surface-muted" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : serials.status === "error" ? (
          <ErrorState
            message={serials.message}
            onRetry={() => setLocalReload((current) => current + 1)}
          />
        ) : serials.data.length === 0 ? (
          <EmptyState
            icon={Barcode}
            title="Sin números de serie"
            description="Activa el control por número de serie en un producto del catálogo y registra una entrada con sus series."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Número de serie</TableHead>
                <TableHead>Producto / Variante</TableHead>
                <TableHead>Almacén</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Actualizado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {serials.data.map((serial) => {
                const variant = variantMap.get(serial.variantId)
                const warehouse = warehouseMap.get(serial.warehouseId)
                return (
                  <TableRow key={serial.id}>
                    <TableCell className="font-mono text-sm font-semibold text-foreground">
                      {serial.serialNumber}
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">
                          {variant?.productName ?? "Variante sin detalle"}
                        </span>
                        <span className="text-xs leading-4 text-text-secondary">
                          <span className="font-mono">
                            {variant?.variantSku ?? shortId(serial.variantId)}
                          </span>
                          {variant ? ` · ${variant.variantName}` : ""}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-text-secondary">
                      {warehouse ? warehouse.name : shortId(serial.warehouseId)}
                    </TableCell>
                    <TableCell>
                      {serial.status === "available" ? (
                        <Badge variant="success">Disponible</Badge>
                      ) : serial.status === "sold" ? (
                        <Badge variant="neutral">Vendido</Badge>
                      ) : (
                        <Badge variant="warning">Baja / ajuste</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-text-secondary tabular-nums">
                      {formatDateTime(serial.updatedAt)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
