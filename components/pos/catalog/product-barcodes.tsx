"use client"

import { useState, type FormEvent } from "react"
import { Barcode, Loader2, Plus, Trash2 } from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  createBarcode,
  deleteBarcode,
  type Barcode as BarcodeItem,
  type BarcodeInput,
  type Product,
} from "@/lib/api/catalog"
import { getErrorMessage } from "@/lib/api/client"
import { ConfirmDeleteDialog } from "@/components/pos/shared/confirm-delete-dialog"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { FieldError } from "@/components/pos/shared/field-error"

/** Códigos de barras de un producto: listado con alta y borrado confirmado. */
export function ProductBarcodes({
  product,
  onChanged,
}: {
  product: Product
  /** Se llama tras cada cambio para recargar el detalle del producto. */
  onChanged: () => void
}) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission("catalog:create")
  const canDelete = hasPermission("catalog:delete")

  const [code, setCode] = useState("")
  const [isPrimary, setIsPrimary] = useState(false)
  const [variantId, setVariantId] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<BarcodeItem | null>(null)

  function variantName(id: string | null): string {
    if (id === null) {
      return "Producto"
    }
    return product.variants.find((variant) => variant.id === id)?.sku ?? "—"
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!canCreate) {
      return
    }

    if (code.trim() === "") {
      setFormError("Introduce el código de barras.")
      return
    }

    const input: BarcodeInput = {
      code: code.trim(),
      isPrimary,
      variantId: variantId === "" ? null : variantId,
    }

    setIsSaving(true)
    setFormError(null)
    try {
      await createBarcode(product.id, input)
      setCode("")
      setIsPrimary(false)
      setVariantId("")
      onChanged()
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section aria-labelledby="barcodes-title" className="flex flex-col gap-4">
      <h3
        id="barcodes-title"
        className="text-base leading-6 font-semibold text-foreground"
      >
        Códigos de barras
      </h3>

      {product.barcodes.length === 0 ? (
        <EmptyState
          icon={Barcode}
          title="Sin códigos de barras"
          description="Añade el código que se lee en caja para este producto."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Principal</TableHead>
              <TableHead>Variante</TableHead>
              {canDelete ? (
                <TableHead className="text-right">Acciones</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {product.barcodes.map((barcode) => (
              <TableRow key={barcode.id}>
                <TableCell className="font-mono text-sm">
                  {barcode.code}
                </TableCell>
                <TableCell>
                  {barcode.isPrimary ? (
                    <Badge variant="success">Sí</Badge>
                  ) : (
                    <Badge variant="neutral">No</Badge>
                  )}
                </TableCell>
                <TableCell className="text-sm text-text-secondary">
                  {variantName(barcode.variantId)}
                </TableCell>
                {canDelete ? (
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="destructive"
                      size="lg"
                      onClick={() => setPendingDelete(barcode)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Eliminar
                    </Button>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {canCreate ? (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="barcode-code">Código</Label>
            <Input
              id="barcode-code"
              className="h-11 font-mono"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="barcode-variant">Variante asociada</Label>
            <Select
              id="barcode-variant"
              className="h-11"
              value={variantId}
              onChange={(event) => setVariantId(event.target.value)}
            >
              <option value="">Producto</option>
              {product.variants.map((variant) => (
                <option key={variant.id} value={variant.id}>
                  {variant.sku}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Switch
            id="barcode-primary"
            checked={isPrimary}
            onCheckedChange={setIsPrimary}
          />
          <Label htmlFor="barcode-primary">Código principal</Label>
        </div>

        {formError !== null ? <FieldError>{formError}</FieldError> : null}

        <Button
          type="submit"
          variant="secondary"
          size="lg"
          className="self-start"
          disabled={isSaving}
        >
          {isSaving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          Añadir código de barras
        </Button>
      </form>
      ) : null}

      {canDelete && pendingDelete !== null ? (
        <ConfirmDeleteDialog
          title="Eliminar código de barras"
          description={`Se eliminará el código "${pendingDelete.code}". Esta acción no se puede deshacer.`}
          confirmLabel="Eliminar código de barras"
          onConfirm={async () => {
            await deleteBarcode(product.id, pendingDelete.id)
            onChanged()
          }}
          onOpenChange={(next) => {
            if (!next) {
              setPendingDelete(null)
            }
          }}
        />
      ) : null}
    </section>
  )
}
