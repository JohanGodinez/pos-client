"use client"

import { useCallback, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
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
import { useAsyncResource } from "@/hooks/use-async-resource"
import { getErrorMessage } from "@/lib/api/client"
import {
  createCustomer,
  updateCustomer,
  type Customer,
} from "@/lib/api/customers"
import { listPriceLists } from "@/lib/api/price-lists"
import { normalizeDecimalString, validateDecimal } from "@/lib/decimal"
import { FieldError } from "@/components/pos/shared/field-error"

const FORM_ID = "customer-form"
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type FormValues = {
  code: string
  name: string
  taxId: string
  email: string
  phone: string
  address: string
  priceListId: string
  creditLimit: string
  notes: string
  active: boolean
}

type FormErrors = Partial<Record<keyof FormValues | "form", string>>

function validateForm(values: FormValues): FormErrors {
  const errors: FormErrors = {}
  if (values.code.trim() === "") {
    errors.code = "Introduce el código del cliente."
  } else if (values.code.trim().length > 32) {
    errors.code = "El código admite como máximo 32 caracteres."
  }

  if (values.name.trim() === "") {
    errors.name = "Introduce el nombre o razón social."
  } else if (values.name.trim().length > 160) {
    errors.name = "El nombre admite como máximo 160 caracteres."
  }

  const email = values.email.trim()
  if (email !== "" && !EMAIL_PATTERN.test(email)) {
    errors.email = "Introduce un correo electrónico válido."
  }

  if (values.creditLimit.trim() !== "") {
    const creditError = validateDecimal(values.creditLimit, "amount")
    if (creditError !== null) {
      errors.creditLimit = creditError
    }
  }

  return errors
}

/** Diálogo para crear o editar un cliente. */
export function CustomerDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer: Customer | null
  onSaved: () => void
}) {
  const isEditing = customer !== null
  const [values, setValues] = useState<FormValues>({
    code: customer?.code ?? "",
    name: customer?.name ?? "",
    taxId: customer?.taxId ?? "",
    email: customer?.email ?? "",
    phone: customer?.phone ?? "",
    address: customer?.address ?? "",
    priceListId: customer?.priceListId ?? "",
    creditLimit: customer?.creditLimit ?? "0.00",
    notes: customer?.notes ?? "",
    active: customer?.active ?? true,
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  const loadLists = useCallback(
    (signal: AbortSignal) => listPriceLists({ active: true }, signal),
    [],
  )
  const priceListsResource = useAsyncResource(
    open ? "customer-dialog-price-lists" : "customer-dialog-price-lists|closed",
    loadLists,
  )
  const priceLists =
    priceListsResource.status === "ready" ? priceListsResource.data : []

  function updateField<K extends keyof FormValues>(
    field: K,
    next: FormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: next }))
    if (errors[field] || errors.form) {
      setErrors((current) => ({ ...current, [field]: undefined, form: undefined }))
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationErrors = validateForm(values)
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      return
    }

    setSubmitting(true)
    setErrors({})
    try {
      const payload = {
        code: values.code.trim(),
        name: values.name.trim(),
        taxId: values.taxId.trim() !== "" ? values.taxId.trim() : null,
        email: values.email.trim() !== "" ? values.email.trim() : null,
        phone: values.phone.trim() !== "" ? values.phone.trim() : null,
        address: values.address.trim() !== "" ? values.address.trim() : null,
        priceListId: values.priceListId !== "" ? values.priceListId : null,
        creditLimit: normalizeDecimalString(values.creditLimit),
        notes: values.notes.trim() !== "" ? values.notes.trim() : null,
        active: values.active,
      }

      if (isEditing) {
        await updateCustomer(customer.id, payload)
      } else {
        await createCustomer(payload)
      }
      onOpenChange(false)
      onSaved()
    } catch (err) {
      setErrors({ form: getErrorMessage(err) })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen)
      }}
      disablePointerDismissal={submitting}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Editar cliente" : "Nuevo cliente"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Actualiza los datos de contacto, límite de crédito o estado del cliente."
              : "Registra un cliente para asociarlo a ventas y consultar su historial de compras."}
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cust-code">Código</Label>
              <Input
                id="cust-code"
                value={values.code}
                maxLength={32}
                placeholder="Ej. CLI-001"
                disabled={submitting}
                aria-invalid={errors.code !== undefined}
                className="font-mono"
                onChange={(e) => updateField("code", e.target.value)}
              />
              {errors.code ? <FieldError>{errors.code}</FieldError> : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cust-tax">Documento fiscal (opcional)</Label>
              <Input
                id="cust-tax"
                value={values.taxId}
                maxLength={40}
                placeholder="RFC / NIT / DNI"
                disabled={submitting}
                className="font-mono"
                onChange={(e) => updateField("taxId", e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cust-name">Nombre o razón social</Label>
            <Input
              id="cust-name"
              value={values.name}
              maxLength={160}
              placeholder="Ej. Ana Pérez o Distribuidora Norte"
              disabled={submitting}
              aria-invalid={errors.name !== undefined}
              onChange={(e) => updateField("name", e.target.value)}
            />
            {errors.name ? <FieldError>{errors.name}</FieldError> : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cust-email">Correo (opcional)</Label>
              <Input
                id="cust-email"
                type="email"
                value={values.email}
                maxLength={160}
                placeholder="cliente@correo.com"
                disabled={submitting}
                aria-invalid={errors.email !== undefined}
                onChange={(e) => updateField("email", e.target.value)}
              />
              {errors.email ? <FieldError>{errors.email}</FieldError> : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cust-phone">Teléfono (opcional)</Label>
              <Input
                id="cust-phone"
                value={values.phone}
                maxLength={40}
                placeholder="555-0100"
                disabled={submitting}
                onChange={(e) => updateField("phone", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cust-address">Dirección (opcional)</Label>
              <Input
                id="cust-address"
                value={values.address}
                maxLength={300}
                placeholder="Calle, número y ciudad"
                disabled={submitting}
                onChange={(e) => updateField("address", e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cust-credit-limit">Límite de crédito</Label>
              <Input
                id="cust-credit-limit"
                inputMode="decimal"
                value={values.creditLimit}
                disabled={submitting}
                aria-invalid={errors.creditLimit !== undefined}
                className="tabular-nums"
                onChange={(e) => updateField("creditLimit", e.target.value)}
              />
              {errors.creditLimit ? (
                <FieldError>{errors.creditLimit}</FieldError>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="cust-price-list">Lista de precios (opcional)</Label>
              <Select
                id="cust-price-list"
                value={values.priceListId}
                disabled={submitting}
                onChange={(e) => updateField("priceListId", e.target.value)}
              >
                <option value="">Precio base estándar</option>
                {priceLists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name} ({list.code})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cust-notes">Notas (opcional)</Label>
            <Textarea
              id="cust-notes"
              rows={2}
              maxLength={500}
              value={values.notes}
              disabled={submitting}
              onChange={(e) => updateField("notes", e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="cust-active"
              checked={values.active}
              disabled={submitting}
              onCheckedChange={(checked) => updateField("active", checked)}
            />
            <Label htmlFor="cust-active" className="font-normal">
              Cliente activo para ventas en caja
            </Label>
          </div>

          {errors.form ? <FieldError>{errors.form}</FieldError> : null}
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
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            {isEditing ? "Guardar cambios" : "Crear cliente"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
