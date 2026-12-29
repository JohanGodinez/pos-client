"use client"

import { useState, type FormEvent } from "react"
import { Layers, Loader2, Plus, Trash2 } from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { Button } from "@/components/ui/button"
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
import {
  createVariant,
  deleteVariant,
  type Product,
  type Variant,
  type VariantInput,
} from "@/lib/api/catalog"
import { getErrorMessage } from "@/lib/api/client"
import { normalizeDecimalString, validateDecimal } from "@/lib/decimal"
import { formatMoney } from "@/lib/format"
import { ConfirmDeleteDialog } from "@/components/pos/shared/confirm-delete-dialog"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { FieldError } from "@/components/pos/shared/field-error"

type AttributeRow = { key: string; value: string }

type VariantFormErrors = {
  sku?: string
  name?: string
  price?: string
  cost?: string
  attributes?: string
  server?: string
}

const EMPTY_ROW: AttributeRow = { key: "", value: "" }

function formatAttributes(attributes: Record<string, string>): string {
  const entries = Object.entries(attributes)
  if (entries.length === 0) {
    return "—"
  }
  return entries.map(([key, value]) => `${key}: ${value}`).join(" · ")
}

/**
 * Variantes de un producto: listado con alta y borrado confirmado.
 *
 * El alta se hace con un formulario en línea; los importes se envían como
 * cadenas decimales no nulas (vacío = "0.00") y se muestran con `formatMoney`.
 */
export function ProductVariants({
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

  const [sku, setSku] = useState("")
  const [name, setName] = useState("")
  const [price, setPrice] = useState("")
  const [cost, setCost] = useState("")
  const [attributes, setAttributes] = useState<AttributeRow[]>([])
  const [errors, setErrors] = useState<VariantFormErrors>({})
  const [isSaving, setIsSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Variant | null>(null)

  function updateRow(index: number, row: AttributeRow) {
    setAttributes((current) =>
      current.map((item, position) => (position === index ? row : item)),
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!canCreate) {
      return
    }

    const nextErrors: VariantFormErrors = {}

    if (sku.trim() === "") {
      nextErrors.sku = "Introduce el SKU de la variante."
    }
    if (name.trim() === "") {
      nextErrors.name = "Introduce el nombre de la variante."
    }
    if (
      attributes.some(
        (row) => row.key.trim() === "" && row.value.trim() !== "",
      )
    ) {
      nextErrors.attributes = "Cada atributo necesita un nombre."
    }

    const priceError = validateDecimal(price, "amount")
    if (priceError !== null) {
      nextErrors.price = priceError
    }

    const costError = validateDecimal(cost, "amount")
    if (costError !== null) {
      nextErrors.cost = costError
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      return
    }

    const input: VariantInput = {
      sku: sku.trim(),
      name: name.trim(),
      attributes: Object.fromEntries(
        attributes
          .map((row) => [row.key.trim(), row.value.trim()] as const)
          .filter(([key]) => key !== ""),
      ),
      price: normalizeDecimalString(price),
      cost: normalizeDecimalString(cost),
      active: true,
    }

    setIsSaving(true)
    setErrors({})
    try {
      await createVariant(product.id, input)
      setSku("")
      setName("")
      setPrice("")
      setCost("")
      setAttributes([])
      onChanged()
    } catch (error) {
      setErrors({ server: getErrorMessage(error) })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section aria-labelledby="variants-title" className="flex flex-col gap-4">
      <h3
        id="variants-title"
        className="text-base leading-6 font-semibold text-foreground"
      >
        Variantes
      </h3>

      {product.variants.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Sin variantes"
          description="Añade una variante si el producto se vende en varias tallas, colores o formatos."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>SKU</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead>Atributos</TableHead>
              <TableHead className="text-right">Precio</TableHead>
              <TableHead className="text-right">Costo</TableHead>
              {canDelete ? (
                <TableHead className="text-right">Acciones</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {product.variants.map((variant) => (
              <TableRow key={variant.id}>
                <TableCell className="font-mono text-sm">
                  {variant.sku}
                </TableCell>
                <TableCell className="text-sm">{variant.name}</TableCell>
                <TableCell className="text-sm text-text-secondary">
                  {formatAttributes(variant.attributes)}
                </TableCell>
                <TableCell className="amount">
                  {formatMoney(variant.price)}
                </TableCell>
                <TableCell className="amount text-text-secondary">
                  {formatMoney(variant.cost)}
                </TableCell>
                {canDelete ? (
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="destructive"
                      size="lg"
                      onClick={() => setPendingDelete(variant)}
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
            <Label htmlFor="variant-sku">SKU</Label>
            <Input
              id="variant-sku"
              className="h-11"
              value={sku}
              aria-invalid={errors.sku ? true : undefined}
              aria-describedby={errors.sku ? "variant-sku-error" : undefined}
              onChange={(event) => setSku(event.target.value)}
            />
            {errors.sku ? (
              <FieldError id="variant-sku-error">{errors.sku}</FieldError>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="variant-name">Nombre</Label>
            <Input
              id="variant-name"
              className="h-11"
              value={name}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? "variant-name-error" : undefined}
              onChange={(event) => setName(event.target.value)}
            />
            {errors.name ? (
              <FieldError id="variant-name-error">{errors.name}</FieldError>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="variant-price">Precio</Label>
            <Input
              id="variant-price"
              className="h-11 text-right tabular-nums"
              inputMode="decimal"
              value={price}
              aria-invalid={errors.price ? true : undefined}
              aria-describedby={
                errors.price ? "variant-price-error" : undefined
              }
              onChange={(event) => setPrice(event.target.value)}
            />
            {errors.price ? (
              <FieldError id="variant-price-error">{errors.price}</FieldError>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="variant-cost">Costo</Label>
            <Input
              id="variant-cost"
              className="h-11 text-right tabular-nums"
              inputMode="decimal"
              value={cost}
              aria-invalid={errors.cost ? true : undefined}
              aria-describedby={errors.cost ? "variant-cost-error" : undefined}
              onChange={(event) => setCost(event.target.value)}
            />
            {errors.cost ? (
              <FieldError id="variant-cost-error">{errors.cost}</FieldError>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm leading-5 font-semibold text-foreground">
            Atributos
          </span>
          {attributes.map((row, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                className="h-11"
                aria-label={`Nombre del atributo ${index + 1}`}
                placeholder="Color"
                value={row.key}
                onChange={(event) =>
                  updateRow(index, { ...row, key: event.target.value })
                }
              />
              <Input
                className="h-11"
                aria-label={`Valor del atributo ${index + 1}`}
                placeholder="Rojo"
                value={row.value}
                onChange={(event) =>
                  updateRow(index, { ...row, value: event.target.value })
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Quitar atributo ${index + 1}`}
                onClick={() =>
                  setAttributes((current) =>
                    current.filter((_, position) => position !== index),
                  )
                }
              >
                <Trash2 className="size-5" aria-hidden="true" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="self-start"
            onClick={() =>
              setAttributes((current) => [...current, { ...EMPTY_ROW }])
            }
          >
            <Plus className="size-4" aria-hidden="true" />
            Añadir atributo
          </Button>
          {errors.attributes ? (
            <FieldError>{errors.attributes}</FieldError>
          ) : null}
        </div>

        {errors.server !== undefined ? (
          <FieldError>{errors.server}</FieldError>
        ) : null}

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
          Añadir variante
        </Button>
      </form>
      ) : null}

      {canDelete && pendingDelete !== null ? (
        <ConfirmDeleteDialog
          title="Eliminar variante"
          description={`Se eliminará la variante "${pendingDelete.name}" (${pendingDelete.sku}). Esta acción no se puede deshacer.`}
          confirmLabel="Eliminar variante"
          onConfirm={async () => {
            await deleteVariant(product.id, pendingDelete.id)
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
