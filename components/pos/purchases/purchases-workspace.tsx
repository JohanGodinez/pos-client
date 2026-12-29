"use client"

import { useCallback, useMemo, useState } from "react"
import {
  Ban,
  Building2,
  CheckCircle2,
  Eye,
  PackageCheck,
  Pencil,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAsyncResource } from "@/hooks/use-async-resource"
import {
  listWarehouses,
  loadVariantCatalog,
  shortId,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import {
  listPurchaseOrders,
  listSuppliers,
  type PurchaseOrder,
  type PurchaseOrderStatus,
  type Supplier,
} from "@/lib/api/purchases"
import { formatDateTime, formatMoney } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { PurchaseOrderDetailDialog } from "./purchase-order-detail-dialog"
import { PurchaseOrderDialog } from "./purchase-order-dialog"
import { PurchaseSupplierDialog } from "./purchase-supplier-dialog"
import { SearchField } from "@/components/pos/shared/search-field"

const SKELETON_ROWS = [0, 1, 2, 3]

/** Gestión de órdenes de compra y proveedores (`/compras`). */
export function PurchasesWorkspace({
  canWrite,
  canReadCatalog,
}: {
  canWrite: boolean
  canReadCatalog: boolean
}) {
  const [tab, setTab] = useState("ordenes")
  const [statusFilter, setStatusFilter] = useState<"" | PurchaseOrderStatus>("")
  const [supplierSearch, setSupplierSearch] = useState("")
  const [reloadToken, setReloadToken] = useState(0)

  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false)
  const [supplierSession, setSupplierSession] = useState(0)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)

  const [orderDialogOpen, setOrderDialogOpen] = useState(false)
  const [orderSession, setOrderSession] = useState(0)

  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null)
  const [detailSession, setDetailSession] = useState(0)

  const fetchSuppliers = useCallback(
    (signal: AbortSignal) => listSuppliers({ limit: 200 }, signal),
    [],
  )
  const suppliers = useAsyncResource(
    `purchases-suppliers|${reloadToken}`,
    fetchSuppliers,
  )

  const fetchWarehouses = useCallback(
    (signal: AbortSignal) => listWarehouses({}, signal),
    [],
  )
  const warehouses = useAsyncResource(
    `purchases-warehouses|${reloadToken}`,
    fetchWarehouses,
  )

  const fetchVariants = useCallback(
    (signal: AbortSignal) =>
      canReadCatalog ? loadVariantCatalog(signal) : Promise.resolve([]),
    [canReadCatalog],
  )
  const catalog = useAsyncResource(
    `purchases-catalog|${canReadCatalog}`,
    fetchVariants,
  )

  const fetchOrders = useCallback(
    (signal: AbortSignal) =>
      listPurchaseOrders(
        {
          status: statusFilter === "" ? undefined : statusFilter,
          limit: 100,
        },
        signal,
      ),
    [statusFilter],
  )
  const orders = useAsyncResource(
    `purchases-orders|${statusFilter}|${reloadToken}`,
    fetchOrders,
  )

  const supplierItems = useMemo(
    () => (suppliers.status === "ready" ? suppliers.data : []),
    [suppliers],
  )
  const warehouseItems = useMemo(
    () => (warehouses.status === "ready" ? warehouses.data : []),
    [warehouses],
  )
  const variantItems = useMemo(
    () => (catalog.status === "ready" ? catalog.data : []),
    [catalog],
  )

  const supplierMap = useMemo(() => {
    const map = new Map<string, Supplier>()
    for (const item of supplierItems) map.set(item.id, item)
    return map
  }, [supplierItems])

  const warehouseMap = useMemo(() => {
    const map = new Map<string, Warehouse>()
    for (const item of warehouseItems) map.set(item.id, item)
    return map
  }, [warehouseItems])

  const variantMap = useMemo(() => {
    const map = new Map<string, VariantCatalogEntry>()
    for (const item of variantItems) map.set(item.variantId, item)
    return map
  }, [variantItems])

  const filteredSuppliers = useMemo(() => {
    const query = supplierSearch.trim().toLowerCase()
    if (query === "") return supplierItems
    return supplierItems.filter(
      (s) =>
        s.code.toLowerCase().includes(query) ||
        s.name.toLowerCase().includes(query) ||
        (s.taxId?.toLowerCase().includes(query) ?? false) ||
        (s.email?.toLowerCase().includes(query) ?? false) ||
        (s.phone?.toLowerCase().includes(query) ?? false),
    )
  }, [supplierItems, supplierSearch])

  const anyDialogOpen =
    supplierDialogOpen || orderDialogOpen || selectedOrder !== null

  function openNewSupplier() {
    setEditingSupplier(null)
    setSupplierSession((c) => c + 1)
    setSupplierDialogOpen(true)
  }

  function openEditSupplier(target: Supplier) {
    setEditingSupplier(target)
    setSupplierSession((c) => c + 1)
    setSupplierDialogOpen(true)
  }

  function openNewOrder() {
    setOrderSession((c) => c + 1)
    setOrderDialogOpen(true)
  }

  function openOrderDetail(target: PurchaseOrder) {
    setSelectedOrder(target)
    setDetailSession((c) => c + 1)
  }

  function reloadAll() {
    setReloadToken((c) => c + 1)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-xl leading-7 font-semibold text-foreground">
          Compras
        </h1>

        {canWrite ? (
          <Button
            type="button"
            size="lg"
            variant={anyDialogOpen ? "secondary" : "primary"}
            disabled={
              supplierItems.filter((s) => s.active).length === 0 ||
              warehouseItems.filter((w) => w.active).length === 0
            }
            onClick={openNewOrder}
          >
            <Plus className="size-5" aria-hidden="true" />
            Nueva orden de compra
          </Button>
        ) : null}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="ordenes">Órdenes de compra</TabsTrigger>
          <TabsTrigger value="proveedores">Proveedores</TabsTrigger>
        </TabsList>

        <TabsContent value="ordenes">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Órdenes de compra</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex min-w-52 max-w-60 flex-col gap-1.5">
                <Label htmlFor="purchases-orders-status">Estado</Label>
                <Select
                  id="purchases-orders-status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "" | PurchaseOrderStatus)
                  }
                >
                  <option value="">Todos los estados</option>
                  <option value="ordered">Pendientes</option>
                  <option value="partial">Parciales</option>
                  <option value="received">Recibidas</option>
                  <option value="cancelled">Canceladas</option>
                </Select>
              </div>

              {orders.status === "loading" ? (
                <Table aria-busy="true">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Folio</TableHead>
                      <TableHead>Proveedor / Almacén</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Fecha</TableHead>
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
                          <div className="h-5 w-20 rounded-full bg-surface-muted" />
                        </TableCell>
                        <TableCell className="amount">
                          <div className="ml-auto h-4 w-20 rounded-sm bg-surface-muted" />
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
              ) : orders.status === "error" ? (
                <ErrorState message={orders.message} onRetry={reloadAll} />
              ) : orders.data.length === 0 ? (
                <EmptyState
                  icon={Truck}
                  title="Sin órdenes de compra"
                  description="Crea una orden de compra a un proveedor para recibir mercancía en inventario."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Folio</TableHead>
                      <TableHead>Proveedor / Almacén</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.data.map((order) => {
                      const sup = supplierMap.get(order.supplierId)
                      const wh = warehouseMap.get(order.warehouseId)
                      return (
                        <TableRow key={order.id}>
                          <TableCell className="font-mono text-sm text-text-secondary">
                            {shortId(order.id)}
                          </TableCell>
                          <TableCell className="text-sm">
                            <div className="flex flex-col">
                              <span className="font-semibold text-foreground">
                                {sup ? sup.name : shortId(order.supplierId)}
                              </span>
                              <span className="text-xs leading-4 text-text-secondary">
                                {wh ? wh.name : shortId(order.warehouseId)} ·{" "}
                                {order.lines.length} líneas
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {order.status === "ordered" ? (
                              <Badge variant="warning">
                                <Truck aria-hidden="true" />
                                Pendiente
                              </Badge>
                            ) : order.status === "partial" ? (
                              <Badge variant="warning">
                                <PackageCheck aria-hidden="true" />
                                Parcial
                              </Badge>
                            ) : order.status === "received" ? (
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
                            {formatMoney(order.total)}
                          </TableCell>
                          <TableCell className="text-sm text-text-secondary tabular-nums">
                            {formatDateTime(order.orderedAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Ver orden ${shortId(order.id)}`}
                              onClick={() => openOrderDetail(order)}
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
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="proveedores">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle>Proveedores</CardTitle>
              {canWrite ? (
                <CardAction>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={openNewSupplier}
                  >
                    <Plus className="size-5" aria-hidden="true" />
                    Nuevo proveedor
                  </Button>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="max-w-[480px]">
                <SearchField
                  id="purchases-suppliers-search"
                  label="Buscar proveedor"
                  placeholder="Código, nombre, documento fiscal o contacto"
                  value={supplierSearch}
                  onChange={setSupplierSearch}
                />
              </div>

              {suppliers.status === "loading" ? (
                <div className="h-32 rounded-lg bg-surface-muted" />
              ) : suppliers.status === "error" ? (
                <ErrorState message={suppliers.message} onRetry={reloadAll} />
              ) : filteredSuppliers.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="Sin proveedores registrados"
                  description="Registra tu primer proveedor para emitir órdenes de compra."
                  action={
                    canWrite ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        onClick={openNewSupplier}
                      >
                        <Plus className="size-5" aria-hidden="true" />
                        Nuevo proveedor
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Código</TableHead>
                      <TableHead>Proveedor</TableHead>
                      <TableHead>Contacto</TableHead>
                      <TableHead>Estado</TableHead>
                      {canWrite ? (
                        <TableHead className="text-right">Acciones</TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSuppliers.map((sup) => (
                      <TableRow key={sup.id}>
                        <TableCell className="font-mono text-sm font-semibold text-foreground">
                          {sup.code}
                        </TableCell>
                        <TableCell className="text-sm">
                          <div className="flex flex-col">
                            <span className="font-semibold text-foreground">
                              {sup.name}
                            </span>
                            {sup.taxId ? (
                              <span className="font-mono text-xs leading-4 text-text-secondary">
                                {sup.taxId}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-text-secondary">
                          <div className="flex flex-col">
                            <span>{sup.phone ?? "—"}</span>
                            {sup.email ? (
                              <span className="text-xs leading-4">
                                {sup.email}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={sup.active ? "success" : "neutral"}>
                            {sup.active ? "Activo" : "Inactivo"}
                          </Badge>
                        </TableCell>
                        {canWrite ? (
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Editar proveedor ${sup.name}`}
                              onClick={() => openEditSupplier(sup)}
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
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {canWrite ? (
        <>
          <PurchaseSupplierDialog
            key={`sup-${supplierSession}`}
            open={supplierDialogOpen}
            onOpenChange={setSupplierDialogOpen}
            supplier={editingSupplier}
            onSaved={reloadAll}
          />
          <PurchaseOrderDialog
            key={`po-${orderSession}`}
            open={orderDialogOpen}
            onOpenChange={setOrderDialogOpen}
            suppliers={supplierItems}
            warehouses={warehouseItems}
            variants={variantItems}
            onSaved={reloadAll}
          />
        </>
      ) : null}

      <PurchaseOrderDetailDialog
        key={selectedOrder ? `${selectedOrder.id}-${detailSession}` : "empty"}
        open={selectedOrder !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setSelectedOrder(null)
        }}
        order={selectedOrder}
        supplierMap={supplierMap}
        warehouseMap={warehouseMap}
        variantMap={variantMap}
        canWrite={canWrite}
        onUpdated={reloadAll}
      />
    </div>
  )
}
