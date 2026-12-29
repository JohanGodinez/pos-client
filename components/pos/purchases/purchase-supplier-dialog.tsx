"use client"

import { useState, type FormEvent } from "react"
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
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { getErrorMessage } from "@/lib/api/client"
import {
  createSupplier,
  updateSupplier,
  type Supplier,
} from "@/lib/api/purchases"
import { FieldError } from "@/components/pos/shared/field-error"

const FORM_ID = "supplier-form"
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type FormValues = {
  code: string
  name: string
  taxId: string
  email: string
  phone: string
  address: string
  notes: string
  active: boolean
}

type FormErrors = Partial<Record<keyof FormValues | "form", string>>

/** Diálogo para crear o editar un proveedor. */
export function PurchaseSupplierDialog({
  open,
  onOpenChange,
  supplier,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  supplier: Supplier | null
  onSaved: () => void
}) {
  const isEditing = supplier !== null
  const [values, setValues] = useState<FormValues>({
    code: supplier?.code ?? "",
    name: supplier?.name ?? "",
    taxId: supplier?.taxId ?? "",
    email: supplier?.email ?? "",
    phone: supplier?.phone ?? "",
    address: supplier?.address ?? "",
    notes: supplier?.notes ?? "",
    active: supplier?.active ?? true,
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)

  function updateField<K extends keyof FormValues>(
    field: K,
    next: FormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: next }))
    if (errors[field] || errors.form) {
      setErrors((current) => ({
        ...current,
        [field]: undefined,
        form: undefined,
      }))
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: FormErrors = {}
    if (values.code.trim() === "") {
      nextErrors.code = "Introduce el código del proveedor."
    }
    if (values.name.trim() === "") {
      nextErrors.name = "Introduce el nombre o razón social."
    }
    if (values.email.trim() !== "" && !EMAIL_PATTERN.test(values.email.trim())) {
      nextErrors.email = "Introduce un correo electrónico válido."
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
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
        notes: values.notes.trim() !== "" ? values.notes.trim() : null,
        active: values.active,
      }
      if (isEditing) {
        await updateSupplier(supplier.id, payload)
      } else {
        await createSupplier(payload)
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
            {isEditing ? "Editar proveedor" : "Nuevo proveedor"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Actualiza los datos del proveedor seleccionado."
              : "Registra un proveedor para emitir órdenes de compra."}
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
              <Label htmlFor="sup-code">Código</Label>
              <Input
                id="sup-code"
                value={values.code}
                maxLength={32}
                placeholder="Ej. PROV-001"
                disabled={submitting}
                aria-invalid={errors.code !== undefined}
                className="font-mono"
                onChange={(e) => updateField("code", e.target.value)}
              />
              {errors.code ? <FieldError>{errors.code}</FieldError> : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sup-tax">Documento fiscal (opcional)</Label>
              <Input
                id="sup-tax"
                value={values.taxId}
                maxLength={40}
                placeholder="RFC / NIT / RUC"
                disabled={submitting}
                className="font-mono"
                onChange={(e) => updateField("taxId", e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sup-name">Nombre o razón social</Label>
            <Input
              id="sup-name"
              value={values.name}
              maxLength={160}
              placeholder="Ej. Distribuidora Central S.A."
              disabled={submitting}
              aria-invalid={errors.name !== undefined}
              onChange={(e) => updateField("name", e.target.value)}
            />
            {errors.name ? <FieldError>{errors.name}</FieldError> : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sup-email">Correo (opcional)</Label>
              <Input
                id="sup-email"
                type="email"
                value={values.email}
                maxLength={160}
                placeholder="ventas@proveedor.com"
                disabled={submitting}
                aria-invalid={errors.email !== undefined}
                onChange={(e) => updateField("email", e.target.value)}
              />
              {errors.email ? <FieldError>{errors.email}</FieldError> : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sup-phone">Teléfono (opcional)</Label>
              <Input
                id="sup-phone"
                value={values.phone}
                maxLength={40}
                placeholder="555-0200"
                disabled={submitting}
                onChange={(e) => updateField("phone", e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sup-address">Dirección (opcional)</Label>
            <Input
              id="sup-address"
              value={values.address}
              maxLength={300}
              disabled={submitting}
              onChange={(e) => updateField("address", e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sup-notes">Notas (opcional)</Label>
            <Textarea
              id="sup-notes"
              rows={2}
              maxLength={500}
              value={values.notes}
              disabled={submitting}
              onChange={(e) => updateField("notes", e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="sup-active"
              checked={values.active}
              disabled={submitting}
              onCheckedChange={(checked) => updateField("active", checked)}
            />
            <Label htmlFor="sup-active" className="font-normal">
              Proveedor activo para nuevas órdenes de compra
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
            {isEditing ? "Guardar cambios" : "Crear proveedor"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
