"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Check, ChevronDown, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { shortId, type VariantCatalogEntry } from "@/lib/api/inventory"
import { cn } from "@/lib/utils"

function formatEntryLabel(entry: VariantCatalogEntry): string {
  return `${entry.productName} · ${entry.variantName} (${entry.variantSku})`
}

/**
 * Selector con búsqueda (combobox) para elegir variantes de producto sin
 * depender de un `<select>` nativo cuando hay más de 5 opciones
 * (`DESIGN.md`, sección 6).
 */
export function VariantPicker({
  id,
  value,
  onChange,
  entries,
  placeholder = "Seleccionar variante",
  emptyLabel = "Todas las variantes",
  allowEmpty = false,
  disabled = false,
  invalid = false,
  describedBy,
}: {
  id: string
  value: string
  onChange: (variantId: string) => void
  entries: readonly VariantCatalogEntry[]
  placeholder?: string
  emptyLabel?: string
  allowEmpty?: boolean
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
}) {
  const listboxId = useId()
  const searchInputId = useId()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)

  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.variantId === value) ?? null,
    [entries, value],
  )

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (normalized === "") {
      return entries
    }
    return entries.filter((entry) => {
      return (
        entry.productName.toLowerCase().includes(normalized) ||
        entry.productSku.toLowerCase().includes(normalized) ||
        entry.variantName.toLowerCase().includes(normalized) ||
        entry.variantSku.toLowerCase().includes(normalized) ||
        entry.variantId.toLowerCase().includes(normalized)
      )
    })
  }, [entries, query])

  const optionCount = (allowEmpty ? 1 : 0) + filtered.length

  useEffect(() => {
    if (!open) {
      return
    }

    const focusTimer = setTimeout(() => {
      searchInputRef.current?.focus()
    }, 0)

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current !== null &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
        setQuery("")
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation()
        setOpen(false)
        setQuery("")
      }
    }

    document.addEventListener("mousedown", handlePointerDown)
    document.addEventListener("keydown", handleEscape)

    return () => {
      clearTimeout(focusTimer)
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("keydown", handleEscape)
    }
  }, [open])

  function openMenu() {
    if (disabled) {
      return
    }
    setActiveIndex(0)
    setOpen(true)
  }

  function closeMenu() {
    setOpen(false)
    setQuery("")
  }

  function selectValue(nextValue: string) {
    onChange(nextValue)
    closeMenu()
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        openMenu()
      }
      return
    }

    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActiveIndex((current) =>
        optionCount === 0 ? 0 : (current + 1) % optionCount,
      )
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActiveIndex((current) =>
        optionCount === 0 ? 0 : (current - 1 + optionCount) % optionCount,
      )
    } else if (event.key === "Enter") {
      event.preventDefault()
      if (optionCount === 0) {
        return
      }
      if (allowEmpty && activeIndex === 0) {
        selectValue("")
        return
      }
      const entryIndex = allowEmpty ? activeIndex - 1 : activeIndex
      const target = filtered[entryIndex]
      if (target) {
        selectValue(target.variantId)
      }
    }
  }

  const displayLabel = selectedEntry
    ? formatEntryLabel(selectedEntry)
    : value !== ""
      ? `Variante ${shortId(value)}`
      : allowEmpty
        ? emptyLabel
        : placeholder

  const isPlaceholder = value === "" && !allowEmpty

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-haspopup="listbox"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          onClick={() => (open ? closeMenu() : openMenu())}
          className={cn(
            "flex h-12 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-border-control bg-surface px-3 pr-10 text-left text-base text-foreground transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-muted disabled:text-text-disabled aria-invalid:border-danger aria-invalid:bg-danger-tint",
            isPlaceholder && "text-text-muted",
            allowEmpty && value !== "" && "pr-18",
          )}
        >
          <span className="truncate">{displayLabel}</span>
          <ChevronDown
            className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
        </button>

        {allowEmpty && value !== "" && !disabled ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Limpiar filtro de variante"
            className="absolute top-1/2 right-8 -translate-y-1/2"
            onClick={(event) => {
              event.stopPropagation()
              onChange("")
            }}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      {open ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Variantes disponibles"
          className="absolute top-[calc(100%+4px)] left-0 z-40 flex w-full min-w-[280px] flex-col gap-2 rounded-lg border border-border bg-surface p-2 shadow-md"
        >
          <div className="relative">
            <label htmlFor={searchInputId} className="sr-only">
              Buscar variante por producto, SKU o nombre
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <Input
              ref={searchInputRef}
              id={searchInputId}
              type="search"
              value={query}
              placeholder="Buscar producto, SKU o variante"
              className="h-11 pl-9 text-sm"
              onChange={(event) => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
            />
          </div>

          <div className="flex max-h-60 flex-col gap-1 overflow-y-auto">
            {allowEmpty ? (
              <button
                type="button"
                role="option"
                aria-selected={value === ""}
                onMouseEnter={() => setActiveIndex(0)}
                onClick={() => selectValue("")}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors duration-[120ms]",
                  value === ""
                    ? "bg-primary-tint font-semibold text-primary"
                    : activeIndex === 0
                      ? "bg-surface-muted text-foreground"
                      : "text-foreground hover:bg-surface-muted",
                )}
              >
                <span>{emptyLabel}</span>
                {value === "" ? (
                  <Check className="size-4 shrink-0" aria-hidden="true" />
                ) : null}
              </button>
            ) : null}

            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-sm text-text-secondary">
                No se encontraron variantes.
              </p>
            ) : (
              filtered.map((entry, idx) => {
                const optionIndex = allowEmpty ? idx + 1 : idx
                const isSelected = value === entry.variantId
                const isActive = activeIndex === optionIndex

                return (
                  <button
                    key={entry.variantId}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(optionIndex)}
                    onClick={() => selectValue(entry.variantId)}
                    className={cn(
                      "flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors duration-[120ms]",
                      isSelected
                        ? "bg-primary-tint text-primary"
                        : isActive
                          ? "bg-surface-muted text-foreground"
                          : "text-foreground hover:bg-surface-muted",
                    )}
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold">
                        {entry.productName} · {entry.variantName}
                      </span>
                      <span className="truncate font-mono text-xs text-text-secondary">
                        {entry.variantSku}
                        {!entry.active ? " · Inactiva" : ""}
                      </span>
                    </span>
                    {isSelected ? (
                      <Check className="size-4 shrink-0" aria-hidden="true" />
                    ) : null}
                  </button>
                )
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
