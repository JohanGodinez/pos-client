"use client"

import { useCallback, useState } from "react"
import { History, Pencil, Plus, UserRound } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { listCustomers, type Customer } from "@/lib/api/customers"
import { formatMoney } from "@/lib/format"
import { CustomerDialog } from "./customer-dialog"
import { CustomerHistoryDialog } from "./customer-history-dialog"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { SearchField } from "@/components/pos/shared/search-field"

const SKELETON_ROWS = [0, 1, 2, 3, 4]

/** Directorio y gestión de clientes (`/clientes`). */
export function CustomersManagement({ canWrite }: { canWrite: boolean }) {
  const [search, setSearch] = useState("")
  const [activeFilter, setActiveFilter] = useState<"all" | "true" | "false">(
    "all",
  )
  const [reloadToken, setReloadToken] = useState(0)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogSession, setDialogSession] = useState(0)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)

  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null)
  const [historySession, setHistorySession] = useState(0)

  const fetchCustomers = useCallback(
    (signal: AbortSignal) =>
      listCustomers(
        {
          search: search.trim() !== "" ? search.trim() : undefined,
          active:
            activeFilter === "all" ? undefined : activeFilter === "true",
          limit: 100,
        },
        signal,
      ),
    [search, activeFilter],
  )

  const customers = useAsyncResource(
    `customers|${search.trim()}|${activeFilter}|${reloadToken}`,
    fetchCustomers,
  )

  function openCreate() {
    setEditingCustomer(null)
    setDialogSession((current) => current + 1)
    setDialogOpen(true)
  }

  function openEdit(target: Customer) {
    setEditingCustomer(target)
    setDialogSession((current) => current + 1)
    setDialogOpen(true)
  }

  function openHistory(target: Customer) {
    setHistoryCustomer(target)
    setHistorySession((current) => current + 1)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-xl leading-7 font-semibold text-foreground">
          Clientes
        </h1>

        {canWrite ? (
          <Button
            type="button"
            size="lg"
            variant={dialogOpen ? "secondary" : "primary"}
            onClick={openCreate}
          >
            <Plus className="size-5" aria-hidden="true" />
            Nuevo cliente
          </Button>
        ) : null}
      </div>

      <Card className="gap-4">
        <CardHeader>
          <CardTitle>Directorio de clientes</CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-72 flex-1 max-w-[480px]">
              <SearchField
                id="customers-search"
                label="Buscar cliente"
                placeholder="Código, nombre, documento fiscal, correo o teléfono"
                value={search}
                onChange={setSearch}
              />
            </div>

            <div className="flex min-w-44 flex-col gap-1.5">
              <Label htmlFor="customers-active-filter">Estado</Label>
              <Select
                id="customers-active-filter"
                value={activeFilter}
                onChange={(event) =>
                  setActiveFilter(
                    event.target.value as "all" | "true" | "false",
                  )
                }
              >
                <option value="all">Todos</option>
                <option value="true">Activos</option>
                <option value="false">Inactivos</option>
              </Select>
            </div>
          </div>

          {customers.status === "loading" ? (
            <Table aria-busy="true">
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Contacto</TableHead>
                  <TableHead className="text-right">Límite / Saldo</TableHead>
                  <TableHead>Estado</TableHead>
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
                      <div className="h-4 w-36 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell className="amount">
                      <div className="ml-auto h-4 w-24 rounded-sm bg-surface-muted" />
                    </TableCell>
                    <TableCell>
                      <div className="h-5 w-16 rounded-full bg-surface-muted" />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : customers.status === "error" ? (
            <ErrorState
              message={customers.message}
              onRetry={() => setReloadToken((current) => current + 1)}
            />
          ) : customers.data.length === 0 ? (
            <EmptyState
              icon={UserRound}
              title="Sin clientes registrados"
              description={
                search.trim() !== "" || activeFilter !== "all"
                  ? "No hay clientes que coincidan con los filtros actuales."
                  : "Registra tu primer cliente para asociarlo a las ventas."
              }
              action={
                search.trim() !== "" || activeFilter !== "all" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => {
                      setSearch("")
                      setActiveFilter("all")
                    }}
                  >
                    Limpiar filtros
                  </Button>
                ) : canWrite ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={openCreate}
                  >
                    <Plus className="size-5" aria-hidden="true" />
                    Nuevo cliente
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Contacto</TableHead>
                  <TableHead className="text-right">Límite / Saldo</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.data.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-mono text-sm font-semibold text-foreground">
                      {item.code}
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">
                          {item.name}
                        </span>
                        {item.taxId ? (
                          <span className="font-mono text-xs leading-4 text-text-secondary">
                            {item.taxId}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-text-secondary">
                      <div className="flex flex-col">
                        <span>{item.phone ?? "—"}</span>
                        {item.email ? (
                          <span className="text-xs leading-4">
                            {item.email}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="amount text-sm">
                      <div className="flex flex-col items-end">
                        <span className="font-semibold text-foreground">
                          {formatMoney(item.creditLimit)}
                        </span>
                        <span className="text-xs leading-4 text-text-secondary">
                          Saldo: {formatMoney(item.creditBalance)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={item.active ? "success" : "neutral"}>
                        {item.active ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Ver historial de ${item.name}`}
                          onClick={() => openHistory(item)}
                        >
                          <History className="size-4" aria-hidden="true" />
                        </Button>
                        {canWrite ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar cliente ${item.name}`}
                            onClick={() => openEdit(item)}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {customers.status === "ready" && customers.data.length > 0 ? (
            <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border px-3 py-2">
              <p className="text-sm leading-5 text-text-secondary tabular-nums">
                Mostrando {customers.data.length} clientes
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {canWrite ? (
        <CustomerDialog
          key={dialogSession}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          customer={editingCustomer}
          onSaved={() => setReloadToken((current) => current + 1)}
        />
      ) : null}

      <CustomerHistoryDialog
        key={historySession}
        open={historyCustomer !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setHistoryCustomer(null)
        }}
        customer={historyCustomer}
        canWrite={canWrite}
        onPaymentRegistered={() => setReloadToken((current) => current + 1)}
      />
    </div>
  )
}
