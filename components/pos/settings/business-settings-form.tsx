"use client"

import { useState, type FormEvent } from "react"
import { Save, Store } from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { useBusinessSettings } from "@/components/pos/layout/settings-provider"
import { useToast } from "@/components/pos/layout/toast-provider"
import { FieldError } from "@/components/pos/shared/field-error"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { getErrorMessage } from "@/lib/api/client"
import { updateBusinessSettings } from "@/lib/api/settings"

/** Formulario de configuración comercial editable para administradores (`/configuracion`). */
export function BusinessSettingsForm() {
  const { hasPermission } = useAuth()
  const { settings, setSettings } = useBusinessSettings()
  const toast = useToast()

  const canUpdate = hasPermission("users:update")

  const [businessName, setBusinessName] = useState(settings.businessName)
  const [taxId, setTaxId] = useState(settings.taxId ?? "")
  const [phone, setPhone] = useState(settings.phone ?? "")
  const [address, setAddress] = useState(settings.address ?? "")
  const [currencyCode, setCurrencyCode] = useState(settings.currencyCode)
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol)
  const [timeZone, setTimeZone] = useState(settings.timeZone)
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter)
  const [syncedUpdatedAt, setSyncedUpdatedAt] = useState(settings.updatedAt)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Sincroniza el formulario cuando llega la carga inicial del servidor.
  if (settings.updatedAt !== syncedUpdatedAt) {
    setSyncedUpdatedAt(settings.updatedAt)
    setBusinessName(settings.businessName)
    setTaxId(settings.taxId ?? "")
    setPhone(settings.phone ?? "")
    setAddress(settings.address ?? "")
    setCurrencyCode(settings.currencyCode)
    setCurrencySymbol(settings.currencySymbol)
    setTimeZone(settings.timeZone)
    setReceiptFooter(settings.receiptFooter)
  }

  if (!canUpdate) {
    return (
      <RestrictedAccess
        title="Acceso restringido"
        description="Solo los administradores con permiso de edición pueden modificar la configuración del negocio."
      />
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const trimmedName = businessName.trim()
    const trimmedCurrency = currencyCode.trim().toUpperCase()
    const trimmedSymbol = currencySymbol.trim()
    const trimmedTz = timeZone.trim()
    const trimmedFooter = receiptFooter.trim()

    if (trimmedName === "") {
      setError("El nombre comercial es obligatorio.")
      return
    }
    if (!/^[A-Z]{3}$/.test(trimmedCurrency)) {
      setError("El código de moneda debe tener 3 letras ISO (ej. USD, NIO, MXN).")
      return
    }
    if (trimmedSymbol === "") {
      setError("El símbolo de moneda es obligatorio.")
      return
    }

    setError(null)
    setSaving(true)

    try {
      const updated = await updateBusinessSettings({
        businessName: trimmedName,
        taxId: taxId.trim() === "" ? null : taxId.trim(),
        phone: phone.trim() === "" ? null : phone.trim(),
        address: address.trim() === "" ? null : address.trim(),
        currencyCode: trimmedCurrency,
        currencySymbol: trimmedSymbol,
        timeZone: trimmedTz || "America/Managua",
        receiptFooter: trimmedFooter || "¡Gracias por su compra!",
      })
      setSettings(updated)
      setSyncedUpdatedAt(updated.updatedAt)
      toast.success("Configuración del negocio guardada.")
    } catch (err) {
      const message = getErrorMessage(err)
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl leading-7 font-semibold text-foreground">
          Configuración del negocio
        </h1>
        <p className="text-sm leading-5 text-text-secondary">
          Estos datos aparecen en la barra superior y en los comprobantes de
          venta impresos.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Store className="size-5 text-primary" aria-hidden="true" />
            Datos comerciales y ticket
          </CardTitle>
          <CardDescription>
            Actualiza la información visible para clientes y cajeros.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label htmlFor="cfg-name">Nombre comercial</Label>
                <Input
                  id="cfg-name"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Ej. Ferretería El Norte"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="cfg-tax-id">RUC / NIT / RFC (opcional)</Label>
                <Input
                  id="cfg-tax-id"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder="Ej. J0310000012345"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="cfg-phone">Teléfono (opcional)</Label>
                <Input
                  id="cfg-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ej. +505 8888-9999"
                />
              </div>

              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label htmlFor="cfg-address">Dirección (opcional)</Label>
                <Input
                  id="cfg-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ej. Av. Central #45, Managua"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="cfg-currency-code">Moneda ISO (3 letras)</Label>
                <Input
                  id="cfg-currency-code"
                  required
                  maxLength={3}
                  value={currencyCode}
                  onChange={(e) =>
                    setCurrencyCode(e.target.value.toUpperCase())
                  }
                  placeholder="USD"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="cfg-currency-symbol">Símbolo de moneda</Label>
                <Input
                  id="cfg-currency-symbol"
                  required
                  maxLength={6}
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  placeholder="$"
                />
              </div>

              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label htmlFor="cfg-timezone">Zona horaria IANA</Label>
                <Input
                  id="cfg-timezone"
                  required
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  placeholder="America/Managua"
                />
              </div>

              <div className="flex flex-col gap-2 sm:col-span-2">
                <Label htmlFor="cfg-footer">Mensaje de pie de ticket</Label>
                <Textarea
                  id="cfg-footer"
                  rows={2}
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  placeholder="¡Gracias por su compra!"
                />
              </div>
            </div>

            {error !== null ? <FieldError>{error}</FieldError> : null}

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={saving}
              >
                <Save className="size-5" aria-hidden="true" />
                {saving ? "Guardando..." : "Guardar configuración"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
