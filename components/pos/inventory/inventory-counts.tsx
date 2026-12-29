"use client"

import { useCallback, useMemo, useState } from "react"
import {
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Plus,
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
  listCounts,
  shortId,
  type StockCount,
  type StockCountStatus,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { formatDateTime } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { InventoryCountDetailDialog } from "./inventory-count-detail-dialog"

const SKELETON_ROWS = [0, 1, 2, 3]

/** Listado y gestión de sesiones de conteo físico (`GET /inventory/counts`). */
export function InventoryCounts({
  warehouseId,
  warehouses,
  variants,
  variantMap,
  reloadToken,
  canWrite,
  onCreateCount,
  onCountChanged,
  openCountRequest,
  onOpenCountConsumed,
}: {
  warehouseId: string
  warehouses: readonly Warehouse[]
  variants: readonly VariantCatalogEntry[]
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  reloadToken: number
  canWrite: boolean
  onCreateCount: () => void
  onCountChanged: () => void
  openCountRequest: StockCount | null
  onOpenCountConsumed: () => void
}) {
  const [statusFilter, setStatusFilter] = useState<"" | StockCountStatus>("")
  const [localReload, setLocalReload] = useState(0)
  const [selectedCount, setSelectedCount] = useState<StockCount | null>(null)
  const [detailSession, setDetailSession] = useState(0)

  const activeCount = openCountRequest ?? selectedCount

  const activeWarehouseCount = useMemo(
    () => warehouses.filter((item) => item.active).length,
    [warehouses],
  )

  const warehouseMap = useMemo(() => {
    const map = new Map<string, Warehouse>()
    for (const item of warehouses) {
      map.set(item.id, item)
    }
    return map
  }, [warehouses])

  const loadCounts = useCallback(
    (signal: AbortSignal) =>
      listCounts(
        {
          warehouseId: warehouseId === "" ? undefined : warehouseId,
          status: statusFilter === "" ? undefined : statusFilter,
        },
        signal,
      ),
    [warehouseId, statusFilter],
  )

  const counts = useAsyncResource(
    `counts|${warehouseId}|${statusFilter}|${reloadToken}|${localReload}`,
    loadCounts,
  )

  function openDetail(count: StockCount) {
    setSelectedCount(count)
    setDetailSession((current) => current + 1)
  }

  return (
    <>
      <Card className="gap-4">
        <CardHeader>
          <CardTitle>Conteos físicos</CardTitle>
          {canWrite ? (
            <CardAction>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={activeWarehouseCount === 0}
                onClick={onCreateCount}
              >
                <Plus className="size-5" aria-hidden="true" />
                Nuevo conteo
              </Button>
            </CardAction>
          ) : null}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex min-w-52 max-w-60 flex-col gap-1.5">
            <Label htmlFor="inventory-counts-status">Estado</Label>
            <Select
              id="inventory-counts-status"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as "" | StockCountStatus)
              }
            >
              <option value="">Todos los estados</option>
              <option value="open">En curso</option>
              <option value="closed">Cerrados</option>
              <option value="cancelled">Cancelados</option>
            </Select>
          </div>

          {counts.status === "loading" ? (
            <Table aria-busy="true">
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Almacén / Tipo</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Variantes</TableHead>
                  <TableHead>Iniciado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SKELETON_ROWS.map((row) => (
                  <TableRow key={row}>
                    <TableCell>
                      <div className="h-4 w-20 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-4 w-48 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-5 w-24 rounded-full bg-surface-muted" />
                    </TableCell>
                    <TableCell className="amount">
                      <div className="ml-auto h-4 w-12 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-4 w-32 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="ml-auto h-4 w-10 rounded-sm bg-surface-muted" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : counts.status === "error" ? (
            <ErrorState
              message={counts.message}
              onRetry={() => setLocalReload((current) => current + 1)}
            />
          ) : counts.data.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="Sin conteos físicos"
              description={
                statusFilter !== ""
                  ? "No hay conteos con el estado seleccionado."
                  : "Inicia un conteo total o cíclico para conciliar tus existencias físicas."
              }
              action={
                statusFilter !== "" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => setStatusFilter("")}
                  >
                    Ver todos los estados
                  </Button>
                ) : canWrite && activeWarehouseCount > 0 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={onCreateCount}
                  >
                    <Plus className="size-5" aria-hidden="true" />
                    Nuevo conteo
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Almacén / Tipo</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Variantes</TableHead>
                  <TableHead>Iniciado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {counts.data.map((item) => {
                  const warehouse = warehouseMap.get(item.warehouseId)
                  const countedLines = item.lines.filter(
                    (l) => l.countedQuantity !== null,
                  ).length

                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-sm text-text-secondary">
                        {shortId(item.id)}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">
                            {warehouse
                              ? warehouse.name
                              : shortId(item.warehouseId)}
                          </span>
                          <span className="text-xs leading-4 text-text-secondary">
                            {item.type === "full"
                              ? "Conteo total"
                              : "Conteo cíclico"}
                            {item.notes ? ` · ${item.notes}` : ""}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {item.status === "open" ? (
                          <Badge variant="warning">
                            <ClipboardCheck aria-hidden="true" />
                            En curso
                          </Badge>
                        ) : item.status === "closed" ? (
                          <Badge variant="success">
                            <CheckCircle2 aria-hidden="true" />
                            Cerrado
                          </Badge>
                        ) : (
                          <Badge variant="neutral">
                            <Ban aria-hidden="true" />
                            Cancelado
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="amount text-sm text-foreground">
                        <span className="font-semibold">{countedLines}</span>
                        <span className="text-text-secondary">
                          /{item.lines.length}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-text-secondary tabular-nums">
                        {formatDateTime(item.startedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Abrir conteo ${shortId(item.id)}`}
                          onClick={() => openDetail(item)}
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}

          {counts.status === "ready" && counts.data.length > 0 ? (
            <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border px-3 py-2">
              <p className="text-sm leading-5 text-text-secondary tabular-nums">
                Mostrando {counts.data.length} conteos
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <InventoryCountDetailDialog
        key={activeCount ? `${activeCount.id}-${detailSession}` : "empty"}
        open={activeCount !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setSelectedCount(null)
            if (openCountRequest !== null) {
              onOpenCountConsumed()
            }
          }
        }}
        initialCount={activeCount}
        warehouseMap={warehouseMap}
        variants={variants}
        variantMap={variantMap}
        canWrite={canWrite}
        onUpdated={() => {
          setLocalReload((current) => current + 1)
          onCountChanged()
        }}
      />
    </>
  )
}
