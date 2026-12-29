"use client"

import { useCallback, useMemo, useState } from "react"
import { Plus } from "lucide-react"
import { AppShell } from "@/components/pos/layout/app-shell"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { ErrorState } from "@/components/pos/shared/error-state"
import { InventoryAdjustmentDialog } from "@/components/pos/inventory/inventory-adjustment-dialog"
import { InventoryAlerts } from "@/components/pos/inventory/inventory-alerts"
import { InventoryBalances } from "@/components/pos/inventory/inventory-balances"
import { InventoryCountCreateDialog } from "@/components/pos/inventory/inventory-count-create-dialog"
import { InventoryCounts } from "@/components/pos/inventory/inventory-counts"
import { InventoryMinStockDialog } from "@/components/pos/inventory/inventory-min-stock-dialog"
import { InventoryMovements } from "@/components/pos/inventory/inventory-movements"
import { InventoryTraceability } from "@/components/pos/inventory/inventory-traceability"
import { InventoryTransferDialog } from "@/components/pos/inventory/inventory-transfer-dialog"
import { InventoryTransfers } from "@/components/pos/inventory/inventory-transfers"
import { InventoryValuation } from "@/components/pos/inventory/inventory-valuation"
import { InventoryWarehouseDialog } from "@/components/pos/inventory/inventory-warehouse-dialog"
import { InventoryWarehouses } from "@/components/pos/inventory/inventory-warehouses"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { useAsyncResource } from "@/hooks/use-async-resource"
import {
  listWarehouses,
  loadVariantCatalog,
  type StockCount,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"

function InventoryContent({
  canWrite,
  canReadCatalog,
}: {
  canWrite: boolean
  canReadCatalog: boolean
}) {
  const [tab, setTab] = useState("saldos")
  const [warehouseId, setWarehouseId] = useState("")
  const [reloadToken, setReloadToken] = useState(0)
  const [warehousesReload, setWarehousesReload] = useState(0)
  const [catalogReload, setCatalogReload] = useState(0)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogSession, setDialogSession] = useState(0)
  const [dialogDefaults, setDialogDefaults] = useState<{
    warehouseId: string
    variantId: string
  }>({ warehouseId: "", variantId: "" })

  const [minStockDialogOpen, setMinStockDialogOpen] = useState(false)
  const [minStockSession, setMinStockSession] = useState(0)
  const [minStockDefaults, setMinStockDefaults] = useState<{
    warehouseId: string
    variantId: string
    minStock: string
  }>({ warehouseId: "", variantId: "", minStock: "0" })

  const [warehouseDialogOpen, setWarehouseDialogOpen] = useState(false)
  const [warehouseDialogSession, setWarehouseDialogSession] = useState(0)
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(
    null,
  )

  const [transferDialogOpen, setTransferDialogOpen] = useState(false)
  const [transferDialogSession, setTransferDialogSession] = useState(0)

  const [countCreateOpen, setCountCreateOpen] = useState(false)
  const [countCreateSession, setCountCreateSession] = useState(0)
  const [newlyCreatedCount, setNewlyCreatedCount] = useState<StockCount | null>(
    null,
  )

  const fetchWarehouses = useCallback(
    (signal: AbortSignal) => listWarehouses({}, signal),
    [],
  )
  const warehouses = useAsyncResource(
    `warehouses|${warehousesReload}`,
    fetchWarehouses,
  )

  const fetchVariants = useCallback(
    (signal: AbortSignal) =>
      canReadCatalog ? loadVariantCatalog(signal) : Promise.resolve([]),
    [canReadCatalog],
  )
  const catalog = useAsyncResource(
    `catalog|${canReadCatalog}|${catalogReload}`,
    fetchVariants,
  )

  const warehouseItems = useMemo(
    () => (warehouses.status === "ready" ? warehouses.data : []),
    [warehouses],
  )
  const variantItems = useMemo(
    () => (catalog.status === "ready" ? catalog.data : []),
    [catalog],
  )
  const variantMap = useMemo(() => {
    const map = new Map<string, VariantCatalogEntry>()
    for (const entry of variantItems) {
      map.set(entry.variantId, entry)
    }
    return map
  }, [variantItems])

  function openAdjustmentDialog(target?: {
    warehouseId: string
    variantId: string
  }) {
    setDialogDefaults({
      warehouseId: target?.warehouseId ?? warehouseId,
      variantId: target?.variantId ?? "",
    })
    setDialogSession((current) => current + 1)
    setDialogOpen(true)
  }

  function openMinStockDialog(target?: {
    warehouseId: string
    variantId: string
    minStock: string
  }) {
    setMinStockDefaults({
      warehouseId: target?.warehouseId ?? warehouseId,
      variantId: target?.variantId ?? "",
      minStock: target?.minStock ?? "0",
    })
    setMinStockSession((current) => current + 1)
    setMinStockDialogOpen(true)
  }

  function openCreateWarehouseDialog() {
    setEditingWarehouse(null)
    setWarehouseDialogSession((current) => current + 1)
    setWarehouseDialogOpen(true)
  }

  function openEditWarehouseDialog(target: Warehouse) {
    setEditingWarehouse(target)
    setWarehouseDialogSession((current) => current + 1)
    setWarehouseDialogOpen(true)
  }

  function openCreateTransferDialog() {
    setTransferDialogSession((current) => current + 1)
    setTransferDialogOpen(true)
  }

  function openCreateCountDialog() {
    setCountCreateSession((current) => current + 1)
    setCountCreateOpen(true)
  }

  function handleInventorySaved() {
    setReloadToken((current) => current + 1)
  }

  function handleWarehouseSaved() {
    setWarehousesReload((current) => current + 1)
    setReloadToken((current) => current + 1)
  }

  const anyDialogOpen =
    dialogOpen ||
    minStockDialogOpen ||
    warehouseDialogOpen ||
    transferDialogOpen ||
    countCreateOpen

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-xl leading-7 font-semibold text-foreground">
          Inventario
        </h1>

        <div className="flex flex-wrap items-end gap-4">
          <div className="flex min-w-60 flex-col gap-2">
            <Label htmlFor="inventory-warehouse-select">Almacén</Label>
            <Select
              id="inventory-warehouse-select"
              value={warehouseId}
              disabled={warehouses.status === "loading"}
              onChange={(event) => setWarehouseId(event.target.value)}
            >
              <option value="">Todos los almacenes</option>
              {warehouseItems.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} ({warehouse.code})
                  {warehouse.active ? "" : " · Inactivo"}
                </option>
              ))}
            </Select>
          </div>

          {canWrite ? (
            <Button
              type="button"
              size="lg"
              variant={anyDialogOpen ? "secondary" : "primary"}
              disabled={warehouses.status !== "ready" || warehouseItems.length === 0}
              onClick={() => openAdjustmentDialog()}
            >
              <Plus className="size-5" aria-hidden="true" />
              Registrar ajuste
            </Button>
          ) : null}
        </div>
      </div>

      {warehouses.status === "error" ? (
        <Card>
          <ErrorState
            message={warehouses.message}
            onRetry={() => setWarehousesReload((current) => current + 1)}
          />
        </Card>
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="saldos">Saldos actuales</TabsTrigger>
            <TabsTrigger value="alertas">Alertas</TabsTrigger>
            <TabsTrigger value="transferencias">Transferencias</TabsTrigger>
            <TabsTrigger value="conteos">Conteos</TabsTrigger>
            <TabsTrigger value="lotes">Lotes y series</TabsTrigger>
            <TabsTrigger value="valorizacion">Valorización</TabsTrigger>
            <TabsTrigger value="kardex">Kardex</TabsTrigger>
            <TabsTrigger value="almacenes">Almacenes</TabsTrigger>
          </TabsList>

          <TabsContent value="saldos">
            <InventoryBalances
              warehouseId={warehouseId}
              warehouses={warehouseItems}
              variantMap={variantMap}
              catalogWarning={
                canReadCatalog && catalog.status === "error"
                  ? catalog.message
                  : null
              }
              onRetryCatalog={() => setCatalogReload((current) => current + 1)}
              reloadToken={reloadToken}
              canWrite={canWrite}
              onRequestAdjustment={openAdjustmentDialog}
              onRequestMinStock={openMinStockDialog}
            />
          </TabsContent>

          <TabsContent value="alertas">
            <InventoryAlerts
              warehouseId={warehouseId}
              warehouses={warehouseItems}
              variantMap={variantMap}
              reloadToken={reloadToken}
              canWrite={canWrite}
              onRequestAdjustment={openAdjustmentDialog}
              onRequestMinStock={openMinStockDialog}
            />
          </TabsContent>

          <TabsContent value="transferencias">
            <InventoryTransfers
              warehouseId={warehouseId}
              warehouses={warehouseItems}
              variantMap={variantMap}
              reloadToken={reloadToken}
              canWrite={canWrite}
              onCreateTransfer={openCreateTransferDialog}
              onTransferChanged={handleInventorySaved}
            />
          </TabsContent>

          <TabsContent value="conteos">
            <InventoryCounts
              warehouseId={warehouseId}
              warehouses={warehouseItems}
              variants={variantItems}
              variantMap={variantMap}
              reloadToken={reloadToken}
              canWrite={canWrite}
              onCreateCount={openCreateCountDialog}
              onCountChanged={handleInventorySaved}
              openCountRequest={newlyCreatedCount}
              onOpenCountConsumed={() => setNewlyCreatedCount(null)}
            />
          </TabsContent>

          <TabsContent value="lotes">
            <InventoryTraceability
              warehouseId={warehouseId}
              warehouses={warehouseItems}
              variantMap={variantMap}
              reloadToken={reloadToken}
            />
          </TabsContent>

          <TabsContent value="valorizacion">
            <InventoryValuation
              warehouseId={warehouseId}
              warehouses={warehouseItems}
              variantMap={variantMap}
              reloadToken={reloadToken}
            />
          </TabsContent>

          <TabsContent value="kardex">
            <InventoryMovements
              warehouseId={warehouseId}
              warehouses={warehouseItems}
              variants={variantItems}
              variantMap={variantMap}
              reloadToken={reloadToken}
            />
          </TabsContent>

          <TabsContent value="almacenes">
            <InventoryWarehouses
              warehouses={warehouseItems}
              loading={warehouses.status === "loading"}
              canWrite={canWrite}
              onCreateWarehouse={openCreateWarehouseDialog}
              onEditWarehouse={openEditWarehouseDialog}
            />
          </TabsContent>
        </Tabs>
      )}

      {canWrite ? (
        <>
          <InventoryAdjustmentDialog
            key={`adj-${dialogSession}`}
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            warehouses={warehouseItems}
            variants={variantItems}
            defaultWarehouseId={dialogDefaults.warehouseId}
            defaultVariantId={dialogDefaults.variantId}
            onSaved={handleInventorySaved}
          />
          <InventoryMinStockDialog
            key={`min-${minStockSession}`}
            open={minStockDialogOpen}
            onOpenChange={setMinStockDialogOpen}
            warehouses={warehouseItems}
            variants={variantItems}
            defaultWarehouseId={minStockDefaults.warehouseId}
            defaultVariantId={minStockDefaults.variantId}
            defaultMinStock={minStockDefaults.minStock}
            onSaved={handleInventorySaved}
          />
          <InventoryWarehouseDialog
            key={`wh-${warehouseDialogSession}`}
            open={warehouseDialogOpen}
            onOpenChange={setWarehouseDialogOpen}
            warehouse={editingWarehouse}
            onSaved={handleWarehouseSaved}
          />
          <InventoryTransferDialog
            key={`tr-${transferDialogSession}`}
            open={transferDialogOpen}
            onOpenChange={setTransferDialogOpen}
            warehouses={warehouseItems}
            variants={variantItems}
            defaultFromWarehouseId={warehouseId}
            onSaved={handleInventorySaved}
          />
          <InventoryCountCreateDialog
            key={`cnt-${countCreateSession}`}
            open={countCreateOpen}
            onOpenChange={setCountCreateOpen}
            warehouses={warehouseItems}
            defaultWarehouseId={warehouseId}
            onCreated={(created) => {
              setNewlyCreatedCount(created)
              handleInventorySaved()
            }}
          />
        </>
      ) : null}
    </div>
  )
}

function InventoryWorkspace() {
  const { hasPermission, hasAnyPermission } = useAuth()

  if (!hasPermission("inventory:read")) {
    return (
      <RestrictedAccess description="No tienes permisos para consultar existencias ni el kardex de inventario." />
    )
  }

  return (
    <InventoryContent
      canWrite={hasPermission("inventory:create")}
      canReadCatalog={hasAnyPermission(["catalog:read", "sales:create"])}
    />
  )
}

export default function InventarioPage() {
  return (
    <AppShell activeId="inventario">
      <InventoryWorkspace />
    </AppShell>
  )
}
