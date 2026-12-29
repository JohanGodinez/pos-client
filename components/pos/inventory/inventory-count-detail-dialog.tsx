"use client"

import { useMemo, useState } from "react"
import {
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Plus,
  Save,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { getErrorMessage } from "@/lib/api/client"
import {
  cancelCount,
  closeCount,
  formatSignedQuantity,
  getDecimalSign,
  shortId,
  upsertCountLines,
  validateMinStock,
  type StockCount,
  type VariantCatalogEntry,
  type Warehouse,
} from "@/lib/api/inventory"
import { normalizeQuantityString, subtractDecimals } from "@/lib/decimal"
import { formatDateTime, formatQuantity } from "@/lib/format"
import { FieldError } from "@/components/pos/shared/field-error"
import { VariantPicker } from "@/components/pos/shared/variant-picker"

/** Diálogo de captura, revisión y cierre de un conteo físico. */
export function InventoryCountDetailDialog({
  open,
  onOpenChange,
  initialCount,
  warehouseMap,
  variants,
  variantMap,
  canWrite,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialCount: StockCount | null
  warehouseMap: ReadonlyMap<string, Warehouse>
  variants: readonly VariantCatalogEntry[]
  variantMap: ReadonlyMap<string, VariantCatalogEntry>
  canWrite: boolean
  onUpdated: () => void
}) {
  const [count, setCount] = useState<StockCount | null>(initialCount)
  const [draftValues, setDraftValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    if (initialCount) {
      for (const line of initialCount.lines) {
        if (line.countedQuantity !== null) {
          initial[line.variantId] = line.countedQuantity
        }
      }
    }
    return initial
  })

  const [newVariantId, setNewVariantId] = useState("")
  const [newQuantity, setNewQuantity] = useState("0")
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [cancelReason, setCancelReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState<
    "save" | "add" | "close" | "cancel" | null
  >(null)

  const existingVariantIds = useMemo(
    () => new Set(count?.lines.map((line) => line.variantId) ?? []),
    [count],
  )

  if (!count) {
    return null
  }

  const warehouse = warehouseMap.get(count.warehouseId)
  const isOpen = count.status === "open"
  const pendingLinesCount = count.lines.filter((line) => {
    const draft = draftValues[line.variantId]
    return (draft === undefined || draft.trim() === "") && line.countedQuantity === null
  }).length

  async function handleAddVariant() {
    if (!count) return
    if (newVariantId === "") {
      setError("Selecciona una variante para agregar al conteo.")
      return
    }
    if (existingVariantIds.has(newVariantId)) {
      setError("Esa variante ya está en la lista; edita su cantidad en la tabla.")
      return
    }
    const qtyError = validateMinStock(newQuantity)
    if (qtyError !== null) {
      setError(qtyError)
      return
    }

    setSubmitting("add")
    setError(null)
    try {
      const normalized = normalizeQuantityString(newQuantity)
      const updated = await upsertCountLines(count.id, {
        lines: [{ variantId: newVariantId, countedQuantity: normalized }],
      })
      setCount(updated)
      setDraftValues((current) => ({
        ...current,
        [newVariantId]: normalized,
      }))
      setNewVariantId("")
      setNewQuantity("0")
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(null)
    }
  }

  async function saveDraftLines(): Promise<StockCount | null> {
    if (!count) return null
    const payloadLines: { variantId: string; countedQuantity: string }[] = []

    for (const line of count.lines) {
      const raw = draftValues[line.variantId]
      if (raw === undefined || raw.trim() === "") {
        continue
      }
      const qtyError = validateMinStock(raw)
      if (qtyError !== null) {
        setError(qtyError)
        return null
      }
      const normalized = normalizeQuantityString(raw)
      if (normalized !== line.countedQuantity) {
        payloadLines.push({
          variantId: line.variantId,
          countedQuantity: normalized,
        })
      }
    }

    if (payloadLines.length === 0) {
      return count
    }

    const updated = await upsertCountLines(count.id, { lines: payloadLines })
    setCount(updated)
    onUpdated()
    return updated
  }

  async function handleSaveProgress() {
    setSubmitting("save")
    setError(null)
    try {
      await saveDraftLines()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(null)
    }
  }

  async function handleCloseCount() {
    if (!count) return
    setSubmitting("close")
    setError(null)
    try {
      const saved = await saveDraftLines()
      if (!saved) {
        return
      }
      await closeCount(saved.id)
      onOpenChange(false)
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(null)
    }
  }

  async function handleCancelCount() {
    if (!count) return
    const trimmed = cancelReason.trim()
    if (trimmed === "") {
      setError("Indica el motivo de cancelación.")
      return
    }
    setSubmitting("cancel")
    setError(null)
    try {
      await cancelCount(count.id, { reason: trimmed })
      onOpenChange(false)
      onUpdated()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(null)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) {
          onOpenChange(nextOpen)
        }
      }}
      disablePointerDismissal={submitting !== null || confirmingCancel}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span>
              Conteo {count.type === "full" ? "total" : "cíclico"}
            </span>
            <span className="font-mono text-sm font-normal text-text-secondary">
              {shortId(count.id)}
            </span>
            {count.status === "open" ? (
              <Badge variant="warning">
                <ClipboardCheck aria-hidden="true" />
                En curso
              </Badge>
            ) : count.status === "closed" ? (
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
          </DialogTitle>
          <DialogDescription>
            Almacén:{" "}
            <strong className="text-foreground">
              {warehouse
                ? `${warehouse.name} (${warehouse.code})`
                : shortId(count.warehouseId)}
            </strong>{" "}
            · Iniciado {formatDateTime(count.startedAt)}
            {count.closedAt
              ? ` · Cerrado ${formatDateTime(count.closedAt)}`
              : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {count.notes ? (
            <p className="text-sm text-text-secondary">
              <strong className="text-foreground">Notas: </strong>
              {count.notes}
            </p>
          ) : null}

          {count.cancelReason ? (
            <div className="rounded-md border border-danger-border bg-danger-tint px-3 py-2 text-sm text-danger">
              <span className="font-semibold">Motivo de cancelación: </span>
              {count.cancelReason}
            </div>
          ) : null}

          {canWrite && isOpen ? (
            <div className="grid grid-cols-1 items-end gap-3 rounded-lg border border-border bg-surface-muted p-3 sm:grid-cols-[1fr_130px_auto]">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="count-add-variant">Agregar variante</Label>
                <VariantPicker
                  id="count-add-variant"
                  entries={variants}
                  value={newVariantId}
                  disabled={submitting !== null}
                  onChange={(next) => {
                    setNewVariantId(next)
                    if (error) setError(null)
                  }}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="count-add-qty">Contado</Label>
                <Input
                  id="count-add-qty"
                  inputMode="decimal"
                  value={newQuantity}
                  disabled={submitting !== null}
                  className="tabular-nums"
                  onChange={(event) => {
                    setNewQuantity(event.target.value)
                    if (error) setError(null)
                  }}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={submitting !== null}
                onClick={() => {
                  void handleAddVariant()
                }}
              >
                {submitting === "add" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="size-5" aria-hidden="true" />
                )}
                Agregar
              </Button>
            </div>
          ) : null}

          {count.lines.length === 0 ? (
            <p className="rounded-lg border border-border bg-surface p-6 text-center text-sm text-text-secondary">
              Todavía no hay variantes en este conteo. Agrega al menos una para
              capturar las existencias físicas.
            </p>
          ) : (
            <div className="max-h-80 overflow-y-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Producto / Variante</TableHead>
                    <TableHead className="text-right">Esperado</TableHead>
                    <TableHead className="text-right">Contado</TableHead>
                    <TableHead className="text-right">Diferencia</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {count.lines.map((line) => {
                    const variant = variantMap.get(line.variantId)
                    const draft = draftValues[line.variantId] ?? ""
                    const hasValidDraft =
                      draft.trim() !== "" && validateMinStock(draft) === null
                    const liveDiff = isOpen
                      ? hasValidDraft
                        ? subtractDecimals(
                            normalizeQuantityString(draft),
                            line.expectedQuantity,
                            3,
                          )
                        : null
                      : line.difference
                    const diffSign =
                      liveDiff !== null ? getDecimalSign(liveDiff) : null

                    return (
                      <TableRow key={line.id}>
                        <TableCell className="text-sm">
                          <div className="flex flex-col">
                            <span className="font-semibold text-foreground">
                              {variant?.productName ?? "Variante sin detalle"}
                            </span>
                            <span className="text-xs leading-4 text-text-secondary">
                              <span className="font-mono">
                                {variant?.variantSku ?? shortId(line.variantId)}
                              </span>
                              {variant ? ` · ${variant.variantName}` : ""}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="amount text-sm text-text-secondary">
                          {formatQuantity(line.expectedQuantity, 3)}
                        </TableCell>
                        <TableCell className="amount text-sm">
                          {canWrite && isOpen ? (
                            <Input
                              aria-label={`Cantidad contada de ${variant?.variantSku ?? shortId(line.variantId)}`}
                              inputMode="decimal"
                              value={draft}
                              placeholder="Sin contar"
                              disabled={submitting !== null}
                              className="ml-auto w-28 text-right tabular-nums"
                              onChange={(event) => {
                                const val = event.target.value
                                setDraftValues((current) => ({
                                  ...current,
                                  [line.variantId]: val,
                                }))
                                if (error) setError(null)
                              }}
                            />
                          ) : (
                            <span className="font-semibold text-foreground">
                              {line.countedQuantity !== null
                                ? formatQuantity(line.countedQuantity, 3)
                                : "—"}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="amount text-sm font-semibold">
                          {liveDiff === null ? (
                            <span className="text-text-muted">—</span>
                          ) : diffSign === 0 ? (
                            <span className="text-success">0</span>
                          ) : diffSign === 1 ? (
                            <span className="text-success">
                              {formatSignedQuantity(liveDiff, 3)}
                            </span>
                          ) : (
                            <span className="text-danger">
                              {formatSignedQuantity(liveDiff, 3)}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {confirmingCancel && isOpen ? (
            <div className="flex flex-col gap-2 rounded-lg border border-danger-border bg-danger-tint p-3">
              <Label htmlFor="count-cancel-reason">
                Motivo de cancelación
              </Label>
              <Textarea
                id="count-cancel-reason"
                rows={2}
                maxLength={500}
                value={cancelReason}
                disabled={submitting !== null}
                placeholder="Explica por qué se cancela este conteo"
                onChange={(event) => {
                  setCancelReason(event.target.value)
                  if (error) setError(null)
                }}
              />
            </div>
          ) : null}

          {error ? <FieldError>{error}</FieldError> : null}
        </div>

        <DialogFooter>
          <DialogClose
            render={
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={submitting !== null}
              />
            }
          >
            Cerrar
          </DialogClose>

          {canWrite && isOpen ? (
            confirmingCancel ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={submitting !== null}
                  onClick={() => {
                    setConfirmingCancel(false)
                    setError(null)
                  }}
                >
                  Volver
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="lg"
                  disabled={submitting !== null}
                  onClick={() => {
                    void handleCancelCount()
                  }}
                >
                  {submitting === "cancel" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  Cancelar conteo
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={submitting !== null}
                  onClick={() => {
                    setConfirmingCancel(true)
                    setError(null)
                  }}
                >
                  Anular sesión
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={submitting !== null || count.lines.length === 0}
                  onClick={() => {
                    void handleSaveProgress()
                  }}
                >
                  {submitting === "save" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="size-4" aria-hidden="true" />
                  )}
                  Guardar avance
                </Button>
                <Button
                  type="button"
                  variant="success"
                  size="lg"
                  disabled={
                    submitting !== null ||
                    count.lines.length === 0 ||
                    pendingLinesCount > 0
                  }
                  onClick={() => {
                    void handleCloseCount()
                  }}
                >
                  {submitting === "close" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-5" aria-hidden="true" />
                  )}
                  Cerrar y ajustar
                </Button>
              </>
            )
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
