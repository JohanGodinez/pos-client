"use client"

import { useCallback, useMemo, useState } from "react"
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Eye,
  Plus,
  Truck,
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
  listTransfers,
  shortId,
  type StockTransfer,
  type StockTransferStatus,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { formatDateTime } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { InventoryTransferDetailDialog } from "./inventory-transfer-detail-dialog"

const SKELETON_ROWS = [0, 1, 2, 3]

/** Listado y gestión de transferencias entre almacenes (`GET /inventory/transfers`). */
export function InventoryTransfers({
  warehouseId,
  warehouses,
  variantMap,
  reloadToken,
  canWrite,
  onCreateTransfer,
  onTransferChanged,
}: {
  warehouseId: string
  warehouses: readonly Warehouse[]
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  reloadToken: number
  canWrite: boolean
  onCreateTransfer: () => void
  onTransferChanged: () => void
}) {
  const [statusFilter, setStatusFilter] = useState<"" | StockTransferStatus>("")
  const [localReload, setLocalReload] = useState(0)
  const [selectedTransfer, setSelectedTransfer] =
    useState<StockTransfer | null>(null)
  const [detailSession, setDetailSession] = useState(0)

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

  const loadTransfers = useCallback(
    (signal: AbortSignal) =>
      listTransfers(
        {
          warehouseId: warehouseId === "" ? undefined : warehouseId,
          status: statusFilter === "" ? undefined : statusFilter,
        },
        signal,
      ),
    [warehouseId, statusFilter],
  )

  const transfers = useAsyncResource(
    `transfers|${warehouseId}|${statusFilter}|${reloadToken}|${localReload}`,
    loadTransfers,
  )

  function openDetail(transfer: StockTransfer) {
    setSelectedTransfer(transfer)
    setDetailSession((current) => current + 1)
  }

  return (
    <>
      <Card className="gap-4">
        <CardHeader>
          <CardTitle>Transferencias entre almacenes</CardTitle>
          {canWrite ? (
            <CardAction>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={activeWarehouseCount < 2}
                onClick={onCreateTransfer}
              >
                <Plus className="size-5" aria-hidden="true" />
                Nueva transferencia
              </Button>
            </CardAction>
          ) : null}
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-52 flex-col gap-1.5">
              <Label htmlFor="inventory-transfers-status">Estado</Label>
              <Select
                id="inventory-transfers-status"
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(
                    event.target.value as "" | StockTransferStatus,
                  )
                }
              >
                <option value="">Todos los estados</option>
                <option value="in_transit">En tránsito</option>
                <option value="received">Recibidas</option>
                <option value="cancelled">Canceladas</option>
              </Select>
            </div>

            {canWrite && activeWarehouseCount < 2 ? (
              <p className="text-sm text-text-secondary">
                Necesitas al menos dos almacenes activos para crear una
                transferencia.
              </p>
            ) : null}
          </div>

          {transfers.status === "loading" ? (
            <Table aria-busy="true">
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Origen → Destino</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Líneas</TableHead>
                  <TableHead>Despachada</TableHead>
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
                      <div className="h-4 w-56 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-5 w-24 rounded-full bg-surface-muted" />
                    </TableCell>
                    <TableCell className="amount">
                      <div className="ml-auto h-4 w-10 rounded-sm bg-surface-muted" />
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
          ) : transfers.status === "error" ? (
            <ErrorState
              message={transfers.message}
              onRetry={() => setLocalReload((current) => current + 1)}
            />
          ) : transfers.data.length === 0 ? (
            <EmptyState
              icon={Truck}
              title="Sin transferencias registradas"
              description={
                statusFilter !== ""
                  ? "No hay transferencias con el estado seleccionado."
                  : "Crea una transferencia para mover existencias entre almacenes."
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
                ) : canWrite && activeWarehouseCount >= 2 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={onCreateTransfer}
                  >
                    <Plus className="size-5" aria-hidden="true" />
                    Nueva transferencia
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Origen → Destino</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Líneas</TableHead>
                  <TableHead>Despachada</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transfers.data.map((transfer) => {
                  const fromWarehouse = warehouseMap.get(
                    transfer.fromWarehouseId,
                  )
                  const toWarehouse = warehouseMap.get(transfer.toWarehouseId)

                  return (
                    <TableRow key={transfer.id}>
                      <TableCell className="font-mono text-sm text-text-secondary">
                        {shortId(transfer.id)}
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">
                            {fromWarehouse
                              ? fromWarehouse.name
                              : shortId(transfer.fromWarehouseId)}
                          </span>
                          <ArrowRight
                            className="size-4 text-text-muted"
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-foreground">
                            {toWarehouse
                              ? toWarehouse.name
                              : shortId(transfer.toWarehouseId)}
                          </span>
                        </div>
                        {transfer.notes ? (
                          <p className="text-xs leading-4 text-text-secondary">
                            {transfer.notes}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {transfer.status === "in_transit" ? (
                          <Badge variant="warning">
                            <Truck aria-hidden="true" />
                            En tránsito
                          </Badge>
                        ) : transfer.status === "received" ? (
                          <Badge variant="success">
                            <CheckCircle2 aria-hidden="true" />
                            Recibida
                          </Badge>
                        ) : (
                          <Badge variant="neutral">
                            <Ban aria-hidden="true" />
                            Cancelada
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="amount text-sm font-semibold text-foreground">
                        {transfer.lines.length}
                      </TableCell>
                      <TableCell className="text-sm text-text-secondary tabular-nums">
                        {formatDateTime(transfer.dispatchedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Ver detalle de transferencia ${shortId(transfer.id)}`}
                          onClick={() => openDetail(transfer)}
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

          {transfers.status === "ready" && transfers.data.length > 0 ? (
            <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border px-3 py-2">
              <p className="text-sm leading-5 text-text-secondary tabular-nums">
                Mostrando {transfers.data.length} transferencias
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <InventoryTransferDetailDialog
        key={detailSession}
        open={selectedTransfer !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setSelectedTransfer(null)
          }
        }}
        transfer={selectedTransfer}
        warehouseMap={warehouseMap}
        variantMap={variantMap}
        canWrite={canWrite}
        onUpdated={() => {
          setLocalReload((current) => current + 1)
          onTransferChanged()
        }}
      />
    </>
  )
}
