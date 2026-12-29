"use client"

import { useCallback, useMemo, useState } from "react"
import {
  ArrowDownLeft,
  ArrowUpRight,
  History,
  SlidersHorizontal,
  type LucideIcon,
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
  formatSignedQuantity,
  listMovements,
  shortId,
  type StockMovementType,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { VariantPicker } from "@/components/pos/shared/variant-picker"

const SKELETON_ROWS = [0, 1, 2, 3, 4]
const LIMIT_OPTIONS = [25, 50, 100, 200] as const

const MOVEMENT_BADGES: Record<
  StockMovementType,
  { label: string; variant: "success" | "danger" | "warning"; icon: LucideIcon }
> = {
  in: { label: "Entrada", variant: "success", icon: ArrowDownLeft },
  out: { label: "Salida", variant: "danger", icon: ArrowUpRight },
  adjustment: { label: "Ajuste", variant: "warning", icon: SlidersHorizontal },
}

const REFERENCE_LABELS: Record<string, string> = {
  sale: "Venta",
  sale_void: "Anulación de venta",
  manual_adjustment: "Ajuste manual",
  purchase: "Compra",
  return: "Devolución",
  transfer: "Transferencia",
  transfer_out: "Transferencia (salida)",
  transfer_in: "Transferencia (recepción)",
  transfer_cancel: "Transferencia (cancelada)",
  stock_count: "Conteo físico",
}

function formatReferenceType(referenceType: string | null): string {
  if (referenceType === null || referenceType === "") {
    return "Sin referencia"
  }
  return REFERENCE_LABELS[referenceType] ?? referenceType
}

/** Historial inmutable de movimientos (Kardex, `GET /inventory/movements`). */
export function InventoryMovements({
  warehouseId,
  warehouses,
  variants,
  variantMap,
  reloadToken,
}: {
  warehouseId: string
  warehouses: readonly Warehouse[]
  variants: readonly VariantCatalogEntry[]
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  reloadToken: number
}) {
  const [variantId, setVariantId] = useState("")
  const [limit, setLimit] = useState<number>(50)
  const [localReload, setLocalReload] = useState(0)

  const loadMovements = useCallback(
    (signal: AbortSignal) =>
      listMovements(
        {
          warehouseId: warehouseId === "" ? undefined : warehouseId,
          variantId: variantId === "" ? undefined : variantId,
          limit,
        },
        signal,
      ),
    [warehouseId, variantId, limit],
  )

  const movements = useAsyncResource(
    `${warehouseId}|${variantId}|${limit}|${reloadToken}|${localReload}`,
    loadMovements,
  )

  const warehouseMap = useMemo(() => {
    const map = new Map<string, Warehouse>()
    for (const warehouse of warehouses) {
      map.set(warehouse.id, warehouse)
    }
    return map
  }, [warehouses])

  function reload() {
    setLocalReload((current) => current + 1)
  }

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Kardex de movimientos</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="grid items-end gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-2">
            <Label htmlFor="kardex-filter-variant">Variante</Label>
            <VariantPicker
              id="kardex-filter-variant"
              value={variantId}
              onChange={setVariantId}
              entries={variants}
              allowEmpty
              emptyLabel="Todas las variantes"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="kardex-filter-limit">Límite de registros</Label>
            <Select
              id="kardex-filter-limit"
              value={String(limit)}
              onChange={(event) => setLimit(Number(event.target.value))}
            >
              {LIMIT_OPTIONS.map((option) => (
                <option key={option} value={String(option)}>
                  Últimos {option}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {movements.status === "loading" ? (
          <Table aria-busy="true">
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Producto / Variante</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
                <TableHead className="text-right">Costo unit.</TableHead>
                <TableHead>Referencia / Motivo</TableHead>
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
                    <div className="h-6 w-20 rounded-full bg-surface-muted" />
                  </TableCell>
                  <TableCell className="amount">
                    <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell className="amount">
                    <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-40 rounded-sm bg-surface-muted" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : movements.status === "error" ? (
          <ErrorState message={movements.message} onRetry={reload} />
        ) : movements.data.length === 0 ? (
          <EmptyState
            icon={History}
            title="Sin movimientos"
            description="No hay movimientos registrados en el Kardex para los filtros seleccionados."
            action={
              variantId !== "" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => setVariantId("")}
                >
                  Mostrar todas las variantes
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Producto / Variante</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
                <TableHead className="text-right">Costo unit.</TableHead>
                <TableHead>Referencia / Motivo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.data.map((movement) => {
                const variant = variantMap.get(movement.variantId)
                const warehouse = warehouseMap.get(movement.warehouseId)
                const badge = MOVEMENT_BADGES[movement.type]
                const BadgeIcon = badge.icon

                return (
                  <TableRow key={movement.id}>
                    <TableCell className="text-sm text-text-secondary tabular-nums">
                      {formatDateTime(movement.createdAt)}
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">
                          {variant
                            ? `${variant.productName} · ${variant.variantName}`
                            : `Variante ${shortId(movement.variantId)}`}
                        </span>
                        <span className="text-xs leading-4 text-text-secondary">
                          <span className="font-mono">
                            {variant?.variantSku ?? movement.variantId}
                          </span>
                          {warehouseId === "" ? (
                            <>
                              {" · "}
                              {warehouse
                                ? warehouse.name
                                : shortId(movement.warehouseId)}
                            </>
                          ) : null}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={badge.variant}>
                        <BadgeIcon aria-hidden="true" />
                        {badge.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="amount">
                      <div className="flex flex-col items-end">
                        <span className="font-semibold text-foreground">
                          {formatSignedQuantity(movement.quantity, 3)}
                        </span>
                        <span className="text-xs leading-4 text-text-secondary tabular-nums">
                          Saldo: {formatQuantity(movement.balanceAfter, 3)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="amount text-sm text-foreground">
                      {movement.unitCost === null
                        ? "—"
                        : formatMoney(movement.unitCost)}
                    </TableCell>
                    <TableCell className="text-sm whitespace-normal">
                      <div className="flex flex-col">
                        <span className="text-foreground">
                          {formatReferenceType(movement.referenceType)}
                          {movement.referenceId !== null ? (
                            <span className="font-mono text-xs text-text-secondary">
                              {" "}
                              · {shortId(movement.referenceId)}
                            </span>
                          ) : null}
                        </span>
                        {movement.reason !== null && movement.reason !== "" ? (
                          <span className="text-xs leading-4 text-text-secondary">
                            {movement.reason}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}

        {movements.status === "ready" && movements.data.length > 0 ? (
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border px-3 py-2">
            <p className="text-sm leading-5 text-text-secondary tabular-nums">
              Mostrando {movements.data.length} movimientos
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
