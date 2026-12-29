"use client"

import { useMemo, useState, type FormEvent } from "react"
import { ClipboardCheck, ClipboardList, Loader2 } from "lucide-react"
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
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { getErrorMessage } from "@/lib/api/client"
import {
  createCount,
  type StockCount,
  type StockCountType,
  type Warehouse,
} from "@/lib/api/inventory"
import { cn } from "@/lib/utils"
import { FieldError } from "@/components/pos/shared/field-error"

const FORM_ID = "inventory-count-create-form"

/** Diálogo para iniciar una sesión de conteo físico total o cíclico. */
export function InventoryCountCreateDialog({
  open,
  onOpenChange,
  warehouses,
  defaultWarehouseId,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  warehouses: readonly Warehouse[]
  defaultWarehouseId: string
  onCreated: (created: StockCount) => void
}) {
  const activeWarehouses = useMemo(
    () => warehouses.filter((item) => item.active),
    [warehouses],
  )
  const initialWarehouseId =
    defaultWarehouseId !== "" &&
    activeWarehouses.some((item) => item.id === defaultWarehouseId)
      ? defaultWarehouseId
      : (activeWarehouses[0]?.id ?? "")

  const [warehouseId, setWarehouseId] = useState(initialWarehouseId)
  const [type, setType] = useState<StockCountType>("cycle")
  const [notes, setNotes] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (warehouseId === "") {
      setError("Selecciona un almacén activo.")
      return
    }
    if (notes.trim().length > 500) {
      setError("Las notas admiten como máximo 500 caracteres.")
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const created = await createCount({
        warehouseId,
        type,
        notes: notes.trim() !== "" ? notes.trim() : undefined,
      })
      onOpenChange(false)
      onCreated(created)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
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
      disablePointerDismissal={submitting || notes.trim() !== ""}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Nuevo conteo físico</DialogTitle>
          <DialogDescription>
            Inicia una sesión de conteo en un almacén. Las existencias no
            cambian hasta que confirmes el cierre.
          </DialogDescription>
        </DialogHeader>

        <form
          id={FORM_ID}
          noValidate
          onSubmit={(event) => {
            void handleSubmit(event)
          }}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="count-warehouse">Almacén</Label>
            <Select
              id="count-warehouse"
              value={warehouseId}
              disabled={submitting}
              onChange={(event) => {
                setWarehouseId(event.target.value)
                if (error) setError(null)
              }}
            >
              <option value="">Selecciona un almacén</option>
              {activeWarehouses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm leading-5 font-semibold text-foreground">
              Tipo de conteo
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setType("cycle")}
                className={cn(
                  "flex min-h-20 flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors",
                  type === "cycle"
                    ? "border-2 border-primary bg-primary-tint text-primary"
                    : "border-border-control bg-surface text-foreground hover:bg-surface-muted",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <ClipboardList className="size-4" aria-hidden="true" />
                  Cíclico
                </span>
                <span className="text-xs leading-4 text-text-secondary">
                  Inicia vacío para capturar solo las variantes que vas a
                  contar.
                </span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => setType("full")}
                className={cn(
                  "flex min-h-20 flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors",
                  type === "full"
                    ? "border-2 border-primary bg-primary-tint text-primary"
                    : "border-border-control bg-surface text-foreground hover:bg-surface-muted",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <ClipboardCheck className="size-4" aria-hidden="true" />
                  Total
                </span>
                <span className="text-xs leading-4 text-text-secondary">
                  Precarga todas las variantes con saldo en el almacén.
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="count-notes">Notas (opcional)</Label>
            <Textarea
              id="count-notes"
              rows={2}
              maxLength={500}
              value={notes}
              disabled={submitting}
              placeholder="Ej. Conteo de cierre de mes o pasillo de bebidas"
              onChange={(event) => {
                setNotes(event.target.value)
                if (error) setError(null)
              }}
            />
          </div>

          {error ? <FieldError>{error}</FieldError> : null}
        </form>

        <DialogFooter>
          <DialogClose
            render={
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={submitting}
              />
            }
          >
            Cancelar
          </DialogClose>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            size="lg"
            disabled={submitting || activeWarehouses.length === 0}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Iniciar conteo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
