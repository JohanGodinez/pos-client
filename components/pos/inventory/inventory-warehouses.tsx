"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Warehouse as WarehouseIcon } from "lucide-react"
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
import type { Warehouse } from "@/lib/api/inventory"
import { formatDateTime } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { SearchField } from "@/components/pos/shared/search-field"

/** Gestión de almacenes registrados en inventario. */
export function InventoryWarehouses({
  warehouses,
  loading,
  canWrite,
  onCreateWarehouse,
  onEditWarehouse,
}: {
  warehouses: readonly Warehouse[]
  loading: boolean
  canWrite: boolean
  onCreateWarehouse: () => void
  onEditWarehouse: (warehouse: Warehouse) => void
}) {
  const [search, setSearch] = useState("")

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (query === "") {
      return warehouses
    }
    return warehouses.filter(
      (item) =>
        item.code.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query),
    )
  }, [warehouses, search])

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Almacenes</CardTitle>
        {canWrite ? (
          <CardAction>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={onCreateWarehouse}
            >
              <Plus className="size-5" aria-hidden="true" />
              Nuevo almacén
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="max-w-[480px]">
          <SearchField
            id="inventory-warehouses-search"
            label="Buscar almacén"
            placeholder="Buscar por código o nombre"
            value={search}
            onChange={setSearch}
          />
        </div>

        {loading ? (
          <Table aria-busy="true">
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Actualizado</TableHead>
                {canWrite ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {[0, 1, 2].map((row) => (
                <TableRow key={row}>
                  <TableCell>
                    <div className="h-4 w-24 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-48 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-5 w-20 rounded-full bg-surface-muted" />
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
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={WarehouseIcon}
            title="Sin almacenes"
            description={
              search.trim() !== ""
                ? "No hay almacenes que coincidan con la búsqueda actual."
                : "Crea el primer almacén para comenzar a registrar existencias."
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
              ) : canWrite ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={onCreateWarehouse}
                >
                  <Plus className="size-5" aria-hidden="true" />
                  Nuevo almacén
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Actualizado</TableHead>
                {canWrite ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-sm font-semibold text-foreground">
                    {item.code}
                  </TableCell>
                  <TableCell className="text-sm text-foreground">
                    {item.name}
                  </TableCell>
                  <TableCell>
                    <Badge variant={item.active ? "success" : "neutral"}>
                      {item.active ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-text-secondary tabular-nums">
                    {formatDateTime(item.updatedAt)}
                  </TableCell>
                  {canWrite ? (
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar almacén ${item.name}`}
                        onClick={() => onEditWarehouse(item)}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {!loading && filtered.length > 0 ? (
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border px-3 py-2">
            <p className="text-sm leading-5 text-text-secondary tabular-nums">
              Mostrando {filtered.length} de {warehouses.length} almacenes
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
