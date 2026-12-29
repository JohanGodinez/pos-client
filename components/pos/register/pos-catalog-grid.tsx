"use client"

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import {
  AlertCircle,
  AlertTriangle,
  CircleCheck,
  Package,
  Search,
  X,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import type { SellableVariantEntry } from "@/lib/api/sales"
import {
  compareDecimals,
  incrementQuantityString,
  validateQuantity,
} from "@/lib/decimal"
import { formatMoney, formatQuantity } from "@/lib/format"
import { cn } from "@/lib/utils"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"

const LOW_STOCK_THRESHOLD = "5"
const SKELETON_TILES = [0, 1, 2, 3, 4, 5, 6, 7]

/**
 * Buscador rápido / lector de código de barras y rejilla táctil de productos
 * (`DESIGN.md`, sección 7).
 *
 * Al pulsar Enter añade directamente si hay coincidencia exacta por código de
 * barras o SKU, o si el filtro devuelve un único resultado.
 */
export function PosCatalogGrid({
  entries,
  catalogStatus,
  catalogError,
  onRetryCatalog,
  balanceMap,
  cartQuantityMap,
  balancesReady,
  balancesError,
  onRetryBalances,
  disabled,
  focusTrigger,
  onAddEntry,
}: {
  entries: readonly SellableVariantEntry[]
  catalogStatus: "loading" | "ready" | "error"
  catalogError: string | null
  onRetryCatalog: () => void
  balanceMap: ReadonlyMap<string, string>
  cartQuantityMap: ReadonlyMap<string, string>
  balancesReady: boolean
  balancesError: string | null
  onRetryBalances: () => void
  disabled: boolean
  /** Incrementar para devolver el foco al buscador/lector tras una acción. */
  focusTrigger: number
  onAddEntry: (entry: SellableVariantEntry) => void
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [query, setQuery] = useState("")
  const [feedback, setFeedback] = useState<{
    tone: "warning" | "danger"
    message: string
  } | null>(null)

  useEffect(() => {
    if (!disabled) {
      inputRef.current?.focus()
    }
  }, [disabled, focusTrigger])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (normalized === "") {
      return entries
    }

    return entries.filter((entry) => {
      return (
        entry.productName.toLowerCase().includes(normalized) ||
        entry.variantName.toLowerCase().includes(normalized) ||
        entry.variantSku.toLowerCase().includes(normalized) ||
        entry.productSku.toLowerCase().includes(normalized) ||
        entry.barcodes.some((code) => code.toLowerCase().includes(normalized))
      )
    })
  }, [entries, query])

  function getStock(variantId: string): string {
    return balanceMap.get(variantId) ?? "0.000"
  }

  function attemptAdd(entry: SellableVariantEntry): boolean {
    if (disabled) {
      return false
    }

    if (balancesReady) {
      const stock = getStock(entry.variantId)
      if (compareDecimals(stock, "0") <= 0) {
        setFeedback({
          tone: "danger",
          message: `${entry.productName} (${entry.variantSku}) no tiene stock disponible en este almacén.`,
        })
        return false
      }
      const inCart = cartQuantityMap.get(entry.variantId)
      if (inCart !== undefined && validateQuantity(inCart) === null) {
        const nextQty = incrementQuantityString(inCart)
        if (compareDecimals(nextQty, stock) > 0) {
          setFeedback({
            tone: "warning",
            message: `Stock máximo alcanzado para ${entry.productName} (${formatQuantity(stock, 3)} disponibles).`,
          })
          return false
        }
      }
    }

    setFeedback(null)
    onAddEntry(entry)
    return true
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = query.trim().toLowerCase()
    if (normalized === "") {
      return
    }

    const barcodeMatches = entries.filter((entry) =>
      entry.barcodes.some((code) => code.toLowerCase() === normalized),
    )
    if (barcodeMatches.length === 1) {
      if (attemptAdd(barcodeMatches[0])) {
        setQuery("")
      }
      inputRef.current?.focus()
      return
    }

    const skuMatches = entries.filter(
      (entry) =>
        entry.variantSku.toLowerCase() === normalized ||
        entry.productSku.toLowerCase() === normalized,
    )
    if (skuMatches.length === 1) {
      if (attemptAdd(skuMatches[0])) {
        setQuery("")
      }
      inputRef.current?.focus()
      return
    }

    if (filtered.length === 1) {
      if (attemptAdd(filtered[0])) {
        setQuery("")
      }
      inputRef.current?.focus()
      return
    }

    if (filtered.length === 0) {
      setFeedback({
        tone: "warning",
        message: `No se encontró ningún producto para «${query.trim()}».`,
      })
      return
    }

    setFeedback({
      tone: "warning",
      message: `Hay ${filtered.length} coincidencias. Selecciona una tarjeta o afina la búsqueda.`,
    })
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <div className="relative">
          <label htmlFor="pos-product-search" className="sr-only">
            Buscar o escanear producto por código de barras, SKU o nombre
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <Input
            ref={inputRef}
            id="pos-product-search"
            type="search"
            value={query}
            disabled={disabled}
            autoComplete="off"
            placeholder="Escanea o escribe para buscar"
            onChange={(event) => {
              setQuery(event.target.value)
              if (feedback !== null) {
                setFeedback(null)
              }
            }}
            className="px-11"
          />
          {query !== "" ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute top-1/2 right-0 -translate-y-1/2"
              aria-label="Limpiar búsqueda"
              onClick={() => {
                setQuery("")
                setFeedback(null)
                inputRef.current?.focus()
              }}
            >
              <X className="size-5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-4 text-text-secondary">
          <span>
            Pulsa{" "}
            <kbd className="rounded-sm border border-border-control bg-surface px-1 font-mono text-xs text-foreground">
              Enter
            </kbd>{" "}
            para añadir coincidencia exacta por código de barras o SKU.
          </span>
          {catalogStatus === "ready" ? (
            <span className="tabular-nums">
              {filtered.length} variantes
            </span>
          ) : null}
        </div>

        {feedback !== null ? (
          <div
            role="alert"
            className={cn(
              "flex items-center gap-2 rounded-md border px-3 py-2 text-sm leading-5",
              feedback.tone === "danger"
                ? "border-danger-border bg-danger-tint text-danger"
                : "border-warning-border bg-warning-tint text-warning",
            )}
          >
            {feedback.tone === "danger" ? (
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
        ) : null}

        {balancesError !== null ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning-border bg-warning-tint px-3 py-2 text-sm leading-5 text-warning"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>
                No se pudieron cargar las existencias: {balancesError}. El
                servidor validará el stock al cobrar.
              </span>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={onRetryBalances}
            >
              Reintentar
            </Button>
          </div>
        ) : null}
      </form>

      {catalogStatus === "loading" ? (
        <div
          aria-busy="true"
          aria-label="Cargando catálogo de productos"
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4"
        >
          {SKELETON_TILES.map((item) => (
            <div
              key={item}
              className="h-32 rounded-lg border border-border bg-surface-muted"
            />
          ))}
        </div>
      ) : catalogStatus === "error" ? (
        <Card>
          <ErrorState
            message={catalogError ?? "No se pudo cargar el catálogo."}
            onRetry={onRetryCatalog}
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Package}
            title={
              query.trim() === ""
                ? "No hay productos activos"
                : "Sin coincidencias"
            }
            description={
              query.trim() === ""
                ? "Activa productos y variantes en Catálogo para vender desde caja."
                : "Prueba con otro nombre, SKU o código de barras."
            }
            action={
              query.trim() !== "" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    setQuery("")
                    inputRef.current?.focus()
                  }}
                >
                  Limpiar búsqueda
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {filtered.map((entry) => {
            const stock = balancesReady ? getStock(entry.variantId) : null
            const isOut = stock !== null && compareDecimals(stock, "0") <= 0
            const isLow =
              stock !== null &&
              !isOut &&
              compareDecimals(stock, LOW_STOCK_THRESHOLD) <= 0
            const tileDisabled = disabled || isOut

            return (
              <button
                key={entry.variantId}
                type="button"
                disabled={tileDisabled}
                onClick={() => attemptAdd(entry)}
                className={cn(
                  "flex min-h-32 flex-col justify-between gap-2 rounded-lg border border-border bg-surface p-3 text-left transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  tileDisabled
                    ? "cursor-not-allowed opacity-60"
                    : "hover:border-primary hover:bg-primary-tint",
                )}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <span className="truncate font-mono text-xs leading-4 text-text-muted">
                    {entry.variantSku}
                  </span>
                  {isOut ? (
                    <Badge variant="danger">
                      <AlertCircle aria-hidden="true" />
                      Sin stock
                    </Badge>
                  ) : isLow && stock !== null ? (
                    <Badge variant="warning">
                      <AlertTriangle aria-hidden="true" />
                      {formatQuantity(stock, 3)}
                    </Badge>
                  ) : stock !== null ? (
                    <Badge variant="success">
                      <CircleCheck aria-hidden="true" />
                      {formatQuantity(stock, 3)}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1">
                  <span className="line-clamp-2 text-sm leading-5 font-semibold text-foreground">
                    {entry.productName}
                  </span>
                  <span className="truncate text-xs leading-4 text-text-secondary">
                    {entry.variantName}
                  </span>
                </div>

                <div className="flex w-full items-baseline justify-between gap-2">
                  <span className="text-xs leading-4 text-text-muted">
                    {entry.unit}
                  </span>
                  <span className="amount text-base leading-6 font-bold text-foreground">
                    {formatMoney(entry.price)}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
