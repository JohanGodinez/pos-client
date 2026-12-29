"use client"

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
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
import { Select } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  createProduct,
  getProduct,
  updateProduct,
  type Brand,
  type Category,
  type Product,
  type ProductInput,
  type ProductStatus,
} from "@/lib/api/catalog"
import { getErrorMessage, isAbortError } from "@/lib/api/client"
import { normalizeDecimalString, validateDecimal } from "@/lib/decimal"
import { ErrorState } from "@/components/pos/shared/error-state"
import { FieldError } from "@/components/pos/shared/field-error"
import { ProductBarcodes } from "./product-barcodes"
import { ProductVariants } from "./product-variants"

const FORM_ID = "product-form"

type ProductFormValues = {
  sku: string
  name: string
  description: string
  categoryId: string
  brandId: string
  status: ProductStatus
  basePrice: string
  cost: string
  taxRate: string
  unit: string
  trackLots: boolean
  trackSerials: boolean
}

type ProductFormErrors = Partial<Record<keyof ProductFormValues, string>>

const EMPTY_FORM: ProductFormValues = {
  sku: "",
  name: "",
  description: "",
  categoryId: "",
  brandId: "",
  status: "active",
  basePrice: "",
  cost: "",
  taxRate: "0.00",
  unit: "UND",
  trackLots: false,
  trackSerials: false,
}

function toFormValues(product: Product): ProductFormValues {
  return {
    sku: product.sku,
    name: product.name,
    description: product.description ?? "",
    categoryId: product.categoryId ?? "",
    brandId: product.brandId ?? "",
    status: product.status,
    basePrice: product.basePrice,
    cost: product.cost,
    taxRate: product.taxRate,
    unit: product.unit,
    trackLots: product.trackLots,
    trackSerials: product.trackSerials,
  }
}

function validate(values: ProductFormValues): ProductFormErrors {
  const errors: ProductFormErrors = {}

  if (values.sku.trim() === "") {
    errors.sku = "Introduce el SKU."
  }
  if (values.name.trim() === "") {
    errors.name = "Introduce el nombre."
  }
  if (values.unit.trim() === "") {
    errors.unit = "Introduce la unidad de venta."
  }

  const basePriceError = validateDecimal(values.basePrice, "amount")
  if (basePriceError !== null) {
    errors.basePrice = basePriceError
  }

  const costError = validateDecimal(values.cost, "amount")
  if (costError !== null) {
    errors.cost = costError
  }

  const taxRateError = validateDecimal(values.taxRate, "taxRate")
  if (taxRateError !== null) {
    errors.taxRate = taxRateError
  }

  return errors
}

/**
 * Los importes se envían como cadenas decimales no nulas, sin pasar por
 * `number`: un campo vacío vale "0.00", igual que el valor por defecto de la
 * API.
 */
function toInput(values: ProductFormValues): ProductInput {
  return {
    sku: values.sku.trim(),
    name: values.name.trim(),
    description:
      values.description.trim() === "" ? null : values.description.trim(),
    categoryId: values.categoryId === "" ? null : values.categoryId,
    brandId: values.brandId === "" ? null : values.brandId,
    status: values.status,
    basePrice: normalizeDecimalString(values.basePrice),
    cost: normalizeDecimalString(values.cost),
    taxRate: normalizeDecimalString(values.taxRate),
    unit: values.unit.trim(),
    trackLots: values.trackLots,
    trackSerials: values.trackSerials,
  }
}

/**
 * Alta y edición de producto.
 *
 * En edición, el diálogo carga el detalle (`GET /catalog/products/:id`) y
 * añade las secciones de variantes y códigos de barras.
 */
export function ProductDialog({
  open,
  onOpenChange,
  productId,
  categories,
  brands,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** `null` para alta; el id del producto para edición. */
  productId: string | null
  categories: Category[]
  brands: Brand[]
  /** Se llama tras guardar para recargar el listado. */
  onSaved: () => void
}) {
  const { hasPermission } = useAuth()
  const isEdit = productId !== null
  const canCreate = hasPermission("catalog:create")
  const canUpdate = hasPermission("catalog:update")
  const canSubmit = isEdit ? canUpdate : canCreate
  const isReadOnly = isEdit && !canUpdate
  const [values, setValues] = useState<ProductFormValues>(EMPTY_FORM)
  const [baseline, setBaseline] = useState<ProductFormValues>(EMPTY_FORM)
  const [errors, setErrors] = useState<ProductFormErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [detail, setDetail] = useState<Product | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(productId !== null)
  const [sectionsError, setSectionsError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const appliedRef = useRef(false)

  useEffect(() => {
    if (!open || productId === null) {
      return
    }

    const controller = new AbortController()
    let active = true

    void getProduct(productId, controller.signal).then(
      (product) => {
        if (!active) {
          return
        }
        setDetail(product)
        setLoadError(null)
        setSectionsError(null)
        setIsLoadingDetail(false)
        // La primera carga rellena el formulario; las recargas posteriores
        // (variantes o códigos de barras) no pisan lo que el usuario escribe.
        if (!appliedRef.current) {
          appliedRef.current = true
          const next = toFormValues(product)
          setValues(next)
          setBaseline(next)
        }
      },
      (error: unknown) => {
        if (!active || isAbortError(error)) {
          return
        }
        // Un fallo al recargar tras crear o borrar una variante o un código
        // de barras no puede desmontar el formulario del producto: el error se
        // acota a esas secciones y el formulario sigue con los cambios.
        if (appliedRef.current) {
          setSectionsError(getErrorMessage(error))
          return
        }
        setLoadError(getErrorMessage(error))
        setIsLoadingDetail(false)
      },
    )

    return () => {
      active = false
      controller.abort()
    }
  }, [open, productId, reloadToken])

  const isDirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(baseline),
    [values, baseline],
  )

  function update<K extends keyof ProductFormValues>(
    field: K,
    value: ProductFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!canSubmit) {
      return
    }

    const nextErrors = validate(values)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      return
    }

    setIsSaving(true)
    setServerError(null)
    try {
      const input = toInput(values)
      if (productId === null) {
        await createProduct(input)
      } else {
        await updateProduct(productId, input)
      }
      onSaved()
      onOpenChange(false)
    } catch (error) {
      setServerError(getErrorMessage(error))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      disablePointerDismissal={canSubmit && isDirty}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? isReadOnly
                ? "Detalle del producto"
                : "Editar producto"
              : "Nuevo producto"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? isReadOnly
                ? "Consulta del producto y gestión de variantes o códigos de barras según tus permisos."
                : "Los cambios se guardan en el servidor y actualizan el listado."
              : "Completa los datos básicos; las variantes y los códigos de barras se añaden después."}
          </DialogDescription>
        </DialogHeader>

        {isLoadingDetail ? (
          <div className="flex flex-col gap-4" aria-busy="true">
            <span className="sr-only">Cargando producto</span>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="h-11 rounded-md bg-surface-muted" />
              <div className="h-11 rounded-md bg-surface-muted" />
              <div className="h-24 rounded-md bg-surface-muted sm:col-span-2" />
              <div className="h-11 rounded-md bg-surface-muted" />
              <div className="h-11 rounded-md bg-surface-muted" />
              <div className="h-11 rounded-md bg-surface-muted" />
              <div className="h-11 rounded-md bg-surface-muted" />
            </div>
          </div>
        ) : loadError !== null ? (
          <ErrorState
            message={loadError}
            onRetry={() => setReloadToken((current) => current + 1)}
          />
        ) : (
          <>
            <form
              id={FORM_ID}
              className="flex flex-col gap-4"
              onSubmit={handleSubmit}
              noValidate
            >
              {serverError !== null ? (
                <FieldError>{serverError}</FieldError>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-sku">SKU</Label>
                  <Input
                    id="product-sku"
                    className="h-11 font-mono"
                    value={values.sku}
                    disabled={isReadOnly}
                    aria-invalid={errors.sku ? true : undefined}
                    aria-describedby={errors.sku ? "product-sku-error" : undefined}
                    onChange={(event) => update("sku", event.target.value)}
                  />
                  {errors.sku ? (
                    <FieldError id="product-sku-error">{errors.sku}</FieldError>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-name">Nombre</Label>
                  <Input
                    id="product-name"
                    className="h-11"
                    value={values.name}
                    disabled={isReadOnly}
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby={
                      errors.name ? "product-name-error" : undefined
                    }
                    onChange={(event) => update("name", event.target.value)}
                  />
                  {errors.name ? (
                    <FieldError id="product-name-error">
                      {errors.name}
                    </FieldError>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2 sm:col-span-2">
                  <Label htmlFor="product-description">Descripción</Label>
                  <Textarea
                    id="product-description"
                    value={values.description}
                    disabled={isReadOnly}
                    onChange={(event) =>
                      update("description", event.target.value)
                    }
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-category">Categoría</Label>
                  <Select
                    id="product-category"
                    className="h-11"
                    value={values.categoryId}
                    disabled={isReadOnly}
                    onChange={(event) =>
                      update("categoryId", event.target.value)
                    }
                  >
                    <option value="">Sin categoría</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-brand">Marca</Label>
                  <Select
                    id="product-brand"
                    className="h-11"
                    value={values.brandId}
                    disabled={isReadOnly}
                    onChange={(event) => update("brandId", event.target.value)}
                  >
                    <option value="">Sin marca</option>
                    {brands.map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-status">Estado</Label>
                  <Select
                    id="product-status"
                    className="h-11"
                    value={values.status}
                    disabled={isReadOnly}
                    onChange={(event) =>
                      update("status", event.target.value as ProductStatus)
                    }
                  >
                    <option value="active">Activo</option>
                    <option value="draft">Borrador</option>
                    <option value="archived">Archivado</option>
                  </Select>
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-unit">Unidad</Label>
                  <Input
                    id="product-unit"
                    className="h-11"
                    value={values.unit}
                    disabled={isReadOnly}
                    aria-invalid={errors.unit ? true : undefined}
                    aria-describedby={
                      errors.unit ? "product-unit-error" : undefined
                    }
                    onChange={(event) => update("unit", event.target.value)}
                  />
                  {errors.unit ? (
                    <FieldError id="product-unit-error">
                      {errors.unit}
                    </FieldError>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-base-price">Precio base</Label>
                  <Input
                    id="product-base-price"
                    className="h-11 text-right tabular-nums"
                    inputMode="decimal"
                    value={values.basePrice}
                    disabled={isReadOnly}
                    aria-invalid={errors.basePrice ? true : undefined}
                    aria-describedby={
                      errors.basePrice ? "product-base-price-error" : undefined
                    }
                    onChange={(event) =>
                      update("basePrice", event.target.value)
                    }
                  />
                  {errors.basePrice ? (
                    <FieldError id="product-base-price-error">
                      {errors.basePrice}
                    </FieldError>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-cost">Costo</Label>
                  <Input
                    id="product-cost"
                    className="h-11 text-right tabular-nums"
                    inputMode="decimal"
                    value={values.cost}
                    disabled={isReadOnly}
                    aria-invalid={errors.cost ? true : undefined}
                    aria-describedby={
                      errors.cost ? "product-cost-error" : undefined
                    }
                    onChange={(event) => update("cost", event.target.value)}
                  />
                  {errors.cost ? (
                    <FieldError id="product-cost-error">
                      {errors.cost}
                    </FieldError>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2">
                  <Label htmlFor="product-tax-rate">Impuesto (%)</Label>
                  <Input
                    id="product-tax-rate"
                    className="h-11 text-right tabular-nums"
                    inputMode="decimal"
                    value={values.taxRate}
                    disabled={isReadOnly}
                    aria-invalid={errors.taxRate ? true : undefined}
                    aria-describedby={
                      errors.taxRate ? "product-tax-rate-error" : undefined
                    }
                    onChange={(event) => update("taxRate", event.target.value)}
                  />
                  {errors.taxRate ? (
                    <FieldError id="product-tax-rate-error">
                      {errors.taxRate}
                    </FieldError>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <Switch
                    id="product-track-lots"
                    checked={values.trackLots}
                    disabled={isReadOnly}
                    onCheckedChange={(checked) => update("trackLots", checked)}
                  />
                  <Label htmlFor="product-track-lots">Controlar lotes</Label>
                </div>

                <div className="flex items-center gap-2">
                  <Switch
                    id="product-track-serials"
                    checked={values.trackSerials}
                    disabled={isReadOnly}
                    onCheckedChange={(checked) =>
                      update("trackSerials", checked)
                    }
                  />
                  <Label htmlFor="product-track-serials">
                    Controlar series
                  </Label>
                </div>
              </div>
            </form>

            {detail !== null ? (
              sectionsError !== null ? (
                <ErrorState
                  message={sectionsError}
                  onRetry={() => setReloadToken((current) => current + 1)}
                />
              ) : (
                <>
                  <ProductVariants
                    product={detail}
                    onChanged={() => setReloadToken((current) => current + 1)}
                  />
                  <ProductBarcodes
                    product={detail}
                    onChanged={() => setReloadToken((current) => current + 1)}
                  />
                </>
              )
            ) : null}
          </>
        )}

        <DialogFooter>
          <DialogClose disabled={isSaving}>
            {isReadOnly ? "Cerrar" : "Cancelar"}
          </DialogClose>
          {canSubmit ? (
            <Button
              type="submit"
              form={FORM_ID}
              size="lg"
              disabled={isSaving || isLoadingDetail || loadError !== null}
            >
              {isSaving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              {isEdit ? "Guardar producto" : "Crear producto"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
