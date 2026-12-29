"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, Clock, Keyboard, Wallet } from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { Badge } from "@/components/ui/badge"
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
  getCurrentCashSession,
  type CashSessionDetail,
} from "@/lib/api/cash"
import {
  listBalances,
  listWarehouses,
  type StockBalance,
  type Warehouse,
} from "@/lib/api/inventory"
import { getPriceList, listPriceLists } from "@/lib/api/price-lists"
import {
  DEFAULT_DISCOUNT_LIMIT_PERCENT_BY_ROLE,
  generateClientUuid,
  getDiscountPolicy,
  loadSellableCatalog,
  type CreateSaleResult,
  type SellableVariantEntry,
} from "@/lib/api/sales"
import { readOfflineCache, saveOfflineCache } from "@/lib/offline/db"
import {
  compareDecimals,
  computeSaleLineAmounts,
  computeSaleTotals,
  incrementQuantityString,
  resolveMaxDiscountPercent,
  subtractDecimals,
  sumDecimals,
  validateQuantity,
  type SaleTotalsResult,
} from "@/lib/decimal"
import { CashSessionPanel } from "@/components/pos/cash/cash-session-panel"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { PosCatalogGrid } from "./pos-catalog-grid"
import { PosCheckoutDialog } from "./pos-checkout-dialog"
import {
  PosHeldSalesDialog,
  type HeldSaleTicket,
} from "./pos-held-sales-dialog"
import {
  EMPTY_DISCOUNT_DRAFT,
  resolveLineDiscount,
  resolveTicketDiscount,
  type CartLine,
  type DiscountDraft,
} from "./pos-sale-types"
import { PosShortcutsDialog } from "./pos-shortcuts-dialog"
import { PosTicketPanel } from "./pos-ticket-panel"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"
import { useToast } from "@/components/pos/layout/toast-provider"

/**
 * Espacio operativo unificado de Venta y Caja (`/caja`).
 *
 * - Selecciona almacén activo (`GET /inventory/warehouses`).
 * - Consulta y gestiona el turno activo (`GET /cash-sessions/current`,
 *   apertura, movimientos y cierre con arqueo).
 * - Gestiona el carrito y ejecuta cobros atómicos/idempotentes (`POST /sales`)
 *   conservando el mismo `clientUuid` ante reintentos por error.
 */
function PosWorkspaceContent({
  canCreateSale,
  canReadCash,
  canCreateCash,
  canUpdateCash,
}: {
  canCreateSale: boolean
  canReadCash: boolean
  canCreateCash: boolean
  canUpdateCash: boolean
}) {
  const { user } = useAuth()
  const toast = useToast()

  const [tab, setTab] = useState(canCreateSale ? "venta" : "turno")
  const activeTab =
    tab === "venta" && canCreateSale
      ? "venta"
      : tab === "turno" && canReadCash
        ? "turno"
        : canCreateSale
          ? "venta"
          : "turno"

  const [selectedWarehouseId, setSelectedWarehouseId] = useState("")
  const [selectedPriceListId, setSelectedPriceListId] = useState("")
  const [warehousesReload, setWarehousesReload] = useState(0)
  const [sessionReload, setSessionReload] = useState(0)
  const [catalogReload, setCatalogReload] = useState(0)
  const [balancesReload, setBalancesReload] = useState(0)

  const [lastClosedSession, setLastClosedSession] =
    useState<CashSessionDetail | null>(null)
  const [lines, setLines] = useState<CartLine[]>([])
  const [ticketDiscount, setTicketDiscount] = useState<DiscountDraft>(
    EMPTY_DISCOUNT_DRAFT,
  )
  const [clientUuid, setClientUuid] = useState<string | null>(null)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [checkoutKey, setCheckoutKey] = useState(0)
  const [checkoutSnapshot, setCheckoutSnapshot] = useState<{
    cashSessionId: string
    totals: SaleTotalsResult
    lines: CartLine[]
  } | null>(null)
  const [searchFocusTrigger, setSearchFocusTrigger] = useState(0)
  const [saleNotice, setSaleNotice] = useState<string | null>(null)
  const [heldSales, setHeldSales] = useState<HeldSaleTicket[]>(() => {
    if (typeof window === "undefined") return []
    try {
      const raw = window.localStorage.getItem("pos_tpv_held_sales_v1")
      if (!raw) return []
      const parsed = JSON.parse(raw) as unknown
      return Array.isArray(parsed) ? (parsed as HeldSaleTicket[]) : []
    } catch {
      return []
    }
  })
  const [heldDialogOpen, setHeldDialogOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)

  function persistHeldSales(next: HeldSaleTicket[]) {
    setHeldSales(next)
    try {
      window.localStorage.setItem("pos_tpv_held_sales_v1", JSON.stringify(next))
    } catch {
      // Ignora cuotas de almacenamiento
    }
  }

  const fetchWarehouses = useCallback(async (signal: AbortSignal) => {
    try {
      const data = await listWarehouses({ active: true }, signal)
      void saveOfflineCache("warehouses_active", data)
      return data
    } catch (err) {
      const cached = await readOfflineCache<Warehouse[]>("warehouses_active")
      if (cached && cached.length > 0) return cached
      throw err
    }
  }, [])
  const warehouses = useAsyncResource(
    `warehouses|${warehousesReload}`,
    fetchWarehouses,
  )

  const warehouseItems = useMemo(
    () => (warehouses.status === "ready" ? warehouses.data : []),
    [warehouses],
  )

  // Usa el almacén elegido o el primero activo disponible por defecto.
  const activeWarehouseId =
    selectedWarehouseId !== "" &&
    warehouseItems.some((item) => item.id === selectedWarehouseId)
      ? selectedWarehouseId
      : (warehouseItems[0]?.id ?? "")

  const activeWarehouse = useMemo(
    () =>
      warehouseItems.find((item) => item.id === activeWarehouseId) ?? null,
    [warehouseItems, activeWarehouseId],
  )

  const fetchSession = useCallback(
    (signal: AbortSignal) =>
      !canReadCash || activeWarehouseId === ""
        ? Promise.resolve(null)
        : getCurrentCashSession({ warehouseId: activeWarehouseId }, signal),
    [canReadCash, activeWarehouseId],
  )
  const currentSession = useAsyncResource(
    `cash-session|${canReadCash}|${activeWarehouseId}|${sessionReload}`,
    fetchSession,
  )

  const canLoadSaleData = canCreateSale && canReadCash

  const fetchCatalog = useCallback(
    async (signal: AbortSignal) => {
      if (!canLoadSaleData) return []
      try {
        const data = await loadSellableCatalog(signal)
        void saveOfflineCache("sellable_catalog", data)
        return data
      } catch (err) {
        const cached =
          await readOfflineCache<SellableVariantEntry[]>("sellable_catalog")
        if (cached && cached.length > 0) return cached
        throw err
      }
    },
    [canLoadSaleData],
  )
  const catalog = useAsyncResource(
    `sellable-catalog|${canLoadSaleData}|${catalogReload}`,
    fetchCatalog,
  )

  const fetchBalances = useCallback(
    async (signal: AbortSignal) => {
      if (!canLoadSaleData || activeWarehouseId === "") return []
      const cacheKey = `balances:${activeWarehouseId}`
      try {
        const data = await listBalances(
          { warehouseId: activeWarehouseId },
          signal,
        )
        void saveOfflineCache(cacheKey, data)
        return data
      } catch (err) {
        const cached = await readOfflineCache<StockBalance[]>(cacheKey)
        if (cached) return cached
        throw err
      }
    },
    [canLoadSaleData, activeWarehouseId],
  )
  const balances = useAsyncResource(
    `balances|${canLoadSaleData}|${activeWarehouseId}|${balancesReload}`,
    fetchBalances,
  )

  const fetchDiscountPolicy = useCallback(
    (signal: AbortSignal) =>
      canLoadSaleData ? getDiscountPolicy(signal) : Promise.resolve(null),
    [canLoadSaleData],
  )
  const discountPolicy = useAsyncResource(
    canLoadSaleData
      ? `discount-policy|${user?.id ?? ""}`
      : "discount-policy|disabled",
    fetchDiscountPolicy,
  )

  const fallbackMaxDiscountPercent = useMemo(
    () =>
      resolveMaxDiscountPercent(
        user?.roles ?? [],
        DEFAULT_DISCOUNT_LIMIT_PERCENT_BY_ROLE,
      ),
    [user],
  )
  const isDiscountPolicyFallback =
    discountPolicy.status !== "ready" || discountPolicy.data === null
  const maxDiscountPercent =
    discountPolicy.status === "ready" && discountPolicy.data !== null
      ? discountPolicy.data.maxDiscountPercent
      : fallbackMaxDiscountPercent

  const fetchPriceLists = useCallback(
    (signal: AbortSignal) =>
      canLoadSaleData
        ? listPriceLists({ active: true }, signal).catch(() => [])
        : Promise.resolve([]),
    [canLoadSaleData],
  )
  const priceListsResource = useAsyncResource(
    `pos-price-lists|${canLoadSaleData}`,
    fetchPriceLists,
  )
  const priceLists = useMemo(
    () => (priceListsResource.status === "ready" ? priceListsResource.data : []),
    [priceListsResource],
  )

  const fetchPriceListDetail = useCallback(
    (signal: AbortSignal) =>
      selectedPriceListId !== ""
        ? getPriceList(selectedPriceListId, signal).catch(() => null)
        : Promise.resolve(null),
    [selectedPriceListId],
  )
  const priceListDetailResource = useAsyncResource(
    `pos-price-list-detail|${selectedPriceListId}`,
    fetchPriceListDetail,
  )

  const priceOverrideMap = useMemo(() => {
    const map = new Map<string, string>()
    if (
      priceListDetailResource.status === "ready" &&
      priceListDetailResource.data !== null
    ) {
      for (const item of priceListDetailResource.data.items) {
        map.set(item.variantId, item.price)
      }
    }
    return map
  }, [priceListDetailResource])

  const catalogEntries = useMemo(() => {
    if (catalog.status !== "ready") return []
    if (priceOverrideMap.size === 0) return catalog.data
    return catalog.data.map((entry) => {
      const override = priceOverrideMap.get(entry.variantId)
      return override !== undefined ? { ...entry, price: override } : entry
    })
  }, [catalog, priceOverrideMap])

  const variantMap = useMemo(() => {
    const map = new Map<string, SellableVariantEntry>()
    for (const entry of catalogEntries) {
      map.set(entry.variantId, entry)
    }
    return map
  }, [catalogEntries])

  const balanceMap = useMemo(() => {
    const map = new Map<string, string>()
    if (balances.status === "ready") {
      for (const row of balances.data) {
        map.set(row.variantId, row.quantity)
      }
    }
    return map
  }, [balances])

  const cartQuantityMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const line of lines) {
      map.set(line.entry.variantId, line.quantity)
    }
    return map
  }, [lines])

  const sessionData =
    currentSession.status === "ready" ? currentSession.data : null

  const checkoutEvaluation = useMemo(() => {
    if (lines.length === 0) {
      return null
    }
    const hasInvalidQty = lines.some(
      (line) => validateQuantity(line.quantity) !== null,
    )
    if (hasInvalidQty) {
      return null
    }

    const resolvedLines: CartLine[] = []
    const grossValues: string[] = []
    const lineDiscountValues: string[] = []

    for (const line of lines) {
      const grossCalc = computeSaleLineAmounts({
        quantity: line.quantity,
        unitPrice: line.entry.price,
        discountAmount: "0.00",
        taxRate: line.entry.taxRate,
      })
      const lineDiscount = resolveLineDiscount(
        line.discountDraft,
        grossCalc.gross,
        maxDiscountPercent,
      )
      if (lineDiscount.error !== null) {
        return null
      }
      resolvedLines.push({
        ...line,
        discountAmount: lineDiscount.amount,
      })
      grossValues.push(grossCalc.gross)
      lineDiscountValues.push(lineDiscount.amount)
    }

    const grossSubtotal = sumDecimals(grossValues)
    const lineDiscountSum = sumDecimals(lineDiscountValues)
    const netSubtotal =
      compareDecimals(lineDiscountSum, grossSubtotal) >= 0
        ? "0.00"
        : subtractDecimals(grossSubtotal, lineDiscountSum)
    const ticketResolved = resolveTicketDiscount(
      ticketDiscount,
      grossSubtotal,
      lineDiscountSum,
      netSubtotal,
      maxDiscountPercent,
    )
    if (ticketResolved.error !== null) {
      return null
    }

    const totals = computeSaleTotals(
      resolvedLines.map((line) => ({
        quantity: line.quantity,
        unitPrice: line.entry.price,
        discountAmount: line.discountAmount,
        taxRate: line.entry.taxRate,
      })),
      ticketResolved.amount,
    )
    if (totals.ticketDiscountExceedsNet) {
      return null
    }

    return { resolvedLines, totals }
  }, [lines, ticketDiscount, maxDiscountPercent])

  function handleWarehouseChange(nextWarehouseId: string) {
    setSelectedWarehouseId(nextWarehouseId)
    setLines([])
    setTicketDiscount(EMPTY_DISCOUNT_DRAFT)
    setClientUuid(null)
    setSaleNotice(null)
  }

  function handleAddEntry(entry: SellableVariantEntry) {
    setSaleNotice(null)
    if (clientUuid === null) {
      setClientUuid(generateClientUuid())
    }
    setLines((current) => {
      const existing = current.find(
        (item) => item.entry.variantId === entry.variantId,
      )
      if (!existing) {
        return [
          ...current,
          {
            entry,
            quantity: "1.000",
            discountAmount: "0.00",
            discountDraft: EMPTY_DISCOUNT_DRAFT,
          },
        ]
      }
      const nextQty =
        validateQuantity(existing.quantity) !== null
          ? "1.000"
          : incrementQuantityString(existing.quantity)
      return current.map((item) =>
        item.entry.variantId === entry.variantId
          ? { ...item, quantity: nextQty }
          : item,
      )
    })
  }

  function handleChangeQuantity(variantId: string, nextQuantity: string) {
    setLines((current) =>
      current.map((item) =>
        item.entry.variantId === variantId
          ? { ...item, quantity: nextQuantity }
          : item,
      ),
    )
  }

  function handleChangeLineDiscount(
    variantId: string,
    nextDraft: DiscountDraft,
  ) {
    setLines((current) =>
      current.map((item) =>
        item.entry.variantId === variantId
          ? { ...item, discountDraft: nextDraft }
          : item,
      ),
    )
  }

  function handleRemoveLine(variantId: string) {
    const isRemovingLast =
      lines.length === 1 && lines[0].entry.variantId === variantId
    setLines((current) =>
      current.filter((item) => item.entry.variantId !== variantId),
    )
    if (isRemovingLast) {
      setClientUuid(null)
      setTicketDiscount(EMPTY_DISCOUNT_DRAFT)
    }
  }

  function handleClearCart() {
    setLines([])
    setTicketDiscount(EMPTY_DISCOUNT_DRAFT)
    setClientUuid(null)
    setSaleNotice(null)
    setSearchFocusTrigger((current) => current + 1)
  }

  function handleOpenCheckout() {
    if (!canCreateSale || sessionData === null || checkoutEvaluation === null) {
      return
    }
    if (clientUuid === null) {
      setClientUuid(generateClientUuid())
    }
    setCheckoutSnapshot({
      cashSessionId: sessionData.id,
      totals: checkoutEvaluation.totals,
      lines: checkoutEvaluation.resolvedLines,
    })
    setCheckoutKey((current) => current + 1)
    setCheckoutOpen(true)
  }

  function handleSaleCompleted(result: CreateSaleResult) {
    setSessionReload((current) => current + 1)
    setBalancesReload((current) => current + 1)
    const message = result.replayed
      ? "Se recuperó la venta ya registrada mediante idempotencia."
      : "Venta registrada correctamente."
    setSaleNotice(message)
    toast.success(message)
  }

  function handleHoldCurrentSale(totalPreview: string) {
    if (lines.length === 0 || activeWarehouseId === "") return
    const ticket: HeldSaleTicket = {
      id: crypto.randomUUID(),
      warehouseId: activeWarehouseId,
      heldAt: new Date().toISOString(),
      label: `Ticket #${heldSales.length + 1}`,
      lines,
      ticketDiscount,
      totalPreview,
    }
    persistHeldSales([ticket, ...heldSales])
    setLines([])
    setTicketDiscount(EMPTY_DISCOUNT_DRAFT)
    setClientUuid(null)
    setSaleNotice("Venta guardada en espera.")
    toast.info("Venta guardada en espera.")
    setSearchFocusTrigger((c) => c + 1)
  }

  useEffect(() => {
    if (activeTab !== "venta" || checkoutOpen || heldDialogOpen) {
      return
    }
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      const isEditable =
        target !== null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)

      if (event.key === "F2") {
        event.preventDefault()
        if (canCreateSale && sessionData !== null && checkoutEvaluation !== null) {
          handleOpenCheckout()
        }
        return
      }
      if (event.key === "F4") {
        event.preventDefault()
        if (lines.length > 0 && activeWarehouseId !== "") {
          handleHoldCurrentSale(checkoutEvaluation?.totals.total ?? "0.00")
        } else {
          setHeldDialogOpen(true)
        }
        return
      }
      if (isEditable || event.ctrlKey || event.metaKey || event.altKey) {
        return
      }
      if (event.key === "/") {
        event.preventDefault()
        setSearchFocusTrigger((current) => current + 1)
      } else if (event.key === "?") {
        event.preventDefault()
        setShortcutsOpen((open) => !open)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  })

  function handleStartNewSale() {
    setCheckoutOpen(false)
    setCheckoutSnapshot(null)
    setLines([])
    setTicketDiscount(EMPTY_DISCOUNT_DRAFT)
    setClientUuid(null)
    setSearchFocusTrigger((current) => current + 1)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl leading-7 font-semibold text-foreground">
            Venta y caja
          </h1>
          {canReadCash && currentSession.status === "ready" ? (
            sessionData !== null ? (
              <Badge variant="success">
                <Clock aria-hidden="true" />
                Turno abierto
              </Badge>
            ) : (
              <Badge variant="neutral">
                <Clock aria-hidden="true" />
                Turno cerrado
              </Badge>
            )
          ) : null}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {canCreateSale ? (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setShortcutsOpen(true)}
              aria-label="Ver atajos de teclado"
            >
              <Keyboard className="size-5" aria-hidden="true" />
              Atajos
              <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-xs text-text-secondary">
                ?
              </kbd>
            </Button>
          ) : null}

          {canCreateSale && priceLists.length > 0 ? (
            <div className="flex min-w-52 flex-col gap-2">
              <Label htmlFor="pos-price-list-select">Tarifa</Label>
              <Select
                id="pos-price-list-select"
                value={selectedPriceListId}
                onChange={(event) => {
                  setSelectedPriceListId(event.target.value)
                }}
              >
                <option value="">Precio base</option>
                {priceLists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name} ({list.code})
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <div className="flex min-w-60 flex-col gap-2">
            <Label htmlFor="pos-warehouse-select">Almacén</Label>
            <Select
              id="pos-warehouse-select"
              value={activeWarehouseId}
              disabled={warehouses.status === "loading" || warehouseItems.length === 0}
              onChange={(event) => handleWarehouseChange(event.target.value)}
            >
              {warehouseItems.length === 0 ? (
                <option value="">Sin almacenes activos</option>
              ) : (
                warehouseItems.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name} ({warehouse.code})
                  </option>
                ))
              )}
            </Select>
          </div>
        </div>
      </div>

      {warehouses.status === "error" ? (
        <Card>
          <ErrorState
            message={warehouses.message}
            onRetry={() => setWarehousesReload((current) => current + 1)}
          />
        </Card>
      ) : warehouses.status === "ready" && warehouseItems.length === 0 ? (
        <Card>
          <EmptyState
            icon={Wallet}
            title="No hay almacenes activos"
            description="Configura al menos un almacén activo en Inventario para abrir caja y vender."
          />
        </Card>
      ) : (
        <Tabs value={activeTab} onValueChange={setTab}>
          <TabsList>
            {canCreateSale ? (
              <TabsTrigger value="venta" className="h-12">
                Venta
              </TabsTrigger>
            ) : null}
            {canReadCash ? (
              <TabsTrigger value="turno" className="h-12">
                Turno de caja
              </TabsTrigger>
            ) : null}
          </TabsList>

          {canCreateSale ? (
            <TabsContent value="venta">
              {!canReadCash ? (
                <Card>
                  <EmptyState
                    icon={Wallet}
                    title="Se requiere acceso al turno de caja"
                    description="Para verificar el turno abierto y cobrar una venta también necesitas el permiso de lectura de caja."
                  />
                </Card>
              ) : currentSession.status === "error" ? (
                <Card>
                  <ErrorState
                    message={currentSession.message}
                    onRetry={() => setSessionReload((current) => current + 1)}
                  />
                </Card>
              ) : currentSession.status === "ready" && sessionData === null ? (
                <Card>
                  <EmptyState
                    icon={Wallet}
                    title="No hay un turno de caja abierto"
                    description={`Abre un turno en ${activeWarehouse?.name ?? "este almacén"} antes de registrar ventas.`}
                    action={
                      canCreateCash ? (
                        <Button
                          type="button"
                          variant="primary"
                          size="lg"
                          onClick={() => setTab("turno")}
                        >
                          <Wallet className="size-5" aria-hidden="true" />
                          Ir a abrir turno
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          size="lg"
                          onClick={() => setTab("turno")}
                        >
                          <Wallet className="size-5" aria-hidden="true" />
                          Ver turno de caja
                        </Button>
                      )
                    }
                  />
                </Card>
              ) : (
              <div className="flex flex-col gap-4">
                {saleNotice !== null ? (
                  <div
                    role="status"
                    className="flex items-center justify-between gap-2 rounded-md border border-success-border bg-success-tint px-3 py-2 text-sm leading-5 text-success"
                  >
                    <span>{saleNotice}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="lg"
                      onClick={() => setSaleNotice(null)}
                    >
                      Ocultar
                    </Button>
                  </div>
                ) : null}

                {currentSession.status === "loading" ? (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-md border border-border bg-surface-muted px-3 py-2 text-sm leading-5 text-text-secondary"
                  >
                    <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                    <span>Verificando turno activo...</span>
                  </div>
                ) : null}

                <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                  <PosCatalogGrid
                    entries={catalogEntries}
                    catalogStatus={catalog.status}
                    catalogError={
                      catalog.status === "error" ? catalog.message : null
                    }
                    onRetryCatalog={() =>
                      setCatalogReload((current) => current + 1)
                    }
                    balanceMap={balanceMap}
                    cartQuantityMap={cartQuantityMap}
                    balancesReady={balances.status === "ready"}
                    balancesError={
                      balances.status === "error" ? balances.message : null
                    }
                    onRetryBalances={() =>
                      setBalancesReload((current) => current + 1)
                    }
                    disabled={sessionData === null}
                    focusTrigger={searchFocusTrigger}
                    onAddEntry={handleAddEntry}
                  />

                  <PosTicketPanel
                    lines={lines}
                    clientUuid={clientUuid}
                    canCheckout={sessionData !== null}
                    balanceMap={balanceMap}
                    balancesReady={balances.status === "ready"}
                    maxDiscountPercent={maxDiscountPercent}
                    isDiscountPolicyFallback={isDiscountPolicyFallback}
                    ticketDiscount={ticketDiscount}
                    onChangeQuantity={handleChangeQuantity}
                    onChangeLineDiscount={handleChangeLineDiscount}
                    onChangeTicketDiscount={setTicketDiscount}
                    onRemoveLine={handleRemoveLine}
                    onClearCart={handleClearCart}
                    onHoldSale={handleHoldCurrentSale}
                    onOpenHeldSales={() => setHeldDialogOpen(true)}
                    heldSalesCount={
                      heldSales.filter(
                        (item) => item.warehouseId === activeWarehouseId,
                      ).length
                    }
                    onOpenCheckout={handleOpenCheckout}
                  />
                </div>
              </div>
            )}
          </TabsContent>
          ) : null}

          {canReadCash ? (
            <TabsContent value="turno">
              <CashSessionPanel
                warehouse={activeWarehouse}
                session={sessionData}
                sessionStatus={currentSession.status}
                sessionError={
                  currentSession.status === "error"
                    ? currentSession.message
                    : null
                }
                lastClosedSession={lastClosedSession}
                canCreateCash={canCreateCash}
                canUpdateCash={canUpdateCash}
                onRetrySession={() => setSessionReload((current) => current + 1)}
                onSessionOpened={() => {
                  setLastClosedSession(null)
                  setSessionReload((current) => current + 1)
                }}
                onMovementAdded={() => {
                  setSessionReload((current) => current + 1)
                }}
                onSessionClosed={(closed) => {
                  setLastClosedSession(closed)
                  setLines([])
                  setTicketDiscount(EMPTY_DISCOUNT_DRAFT)
                  setClientUuid(null)
                  setSaleNotice(null)
                  setSessionReload((current) => current + 1)
                }}
              />
            </TabsContent>
          ) : null}
        </Tabs>
      )}

      <PosShortcutsDialog
        open={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
      />

      {canCreateSale ? (
        <PosHeldSalesDialog
          open={heldDialogOpen}
          onOpenChange={setHeldDialogOpen}
          heldSales={heldSales.filter(
            (item) => item.warehouseId === activeWarehouseId,
          )}
          hasActiveCart={lines.length > 0}
          onResume={(ticket) => {
            const remaining = heldSales.filter((item) => item.id !== ticket.id)
            if (lines.length > 0 && activeWarehouseId !== "") {
              const swapped: HeldSaleTicket = {
                id: crypto.randomUUID(),
                warehouseId: activeWarehouseId,
                heldAt: new Date().toISOString(),
                label: `Ticket #${remaining.length + 1}`,
                lines,
                ticketDiscount,
                totalPreview: "0.00",
              }
              persistHeldSales([swapped, ...remaining])
            } else {
              persistHeldSales(remaining)
            }
            setLines(ticket.lines)
            setTicketDiscount(ticket.ticketDiscount)
            setClientUuid(generateClientUuid())
            setSaleNotice(`Retomada venta en espera (${ticket.label}).`)
            setSearchFocusTrigger((c) => c + 1)
          }}
          onDiscard={(id) => {
            persistHeldSales(heldSales.filter((item) => item.id !== id))
          }}
        />
      ) : null}

      {canCreateSale &&
      checkoutOpen &&
      checkoutSnapshot !== null &&
      clientUuid !== null ? (
        <PosCheckoutDialog
          key={`checkout-${checkoutKey}`}
          open={checkoutOpen}
          onOpenChange={(nextOpen) => {
            setCheckoutOpen(nextOpen)
            if (!nextOpen) {
              setCheckoutSnapshot(null)
            }
          }}
          cashSessionId={checkoutSnapshot.cashSessionId}
          clientUuid={clientUuid}
          lines={checkoutSnapshot.lines}
          totals={checkoutSnapshot.totals}
          variantMap={variantMap}
          warehouseName={
            activeWarehouse
              ? `${activeWarehouse.name} (${activeWarehouse.code})`
              : undefined
          }
          onSaleCompleted={handleSaleCompleted}
          onStartNewSale={handleStartNewSale}
        />
      ) : null}
    </div>
  )
}

export function PosWorkspace() {
  const { hasAnyPermission, hasPermission } = useAuth()

  if (!hasAnyPermission(["sales:create", "cash:read"])) {
    return (
      <RestrictedAccess description="No tienes permisos para operar turnos de caja ni registrar ventas." />
    )
  }

  return (
    <PosWorkspaceContent
      canCreateSale={hasPermission("sales:create")}
      canReadCash={hasPermission("cash:read")}
      canCreateCash={hasPermission("cash:create")}
      canUpdateCash={hasPermission("cash:update")}
    />
  )
}
