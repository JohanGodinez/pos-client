"use client"

import { useCallback, useMemo, useState, type FormEvent } from "react"
import { ListChecks, Pencil, Plus, Tag, Trash2 } from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { useToast } from "@/components/pos/layout/toast-provider"
import { ConfirmDeleteDialog } from "@/components/pos/shared/confirm-delete-dialog"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { FieldError } from "@/components/pos/shared/field-error"
import { VariantPicker } from "@/components/pos/shared/variant-picker"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAsyncResource } from "@/hooks/use-async-resource"
import { getErrorMessage } from "@/lib/api/client"
import { loadVariantCatalog, type VariantCatalogEntry } from "@/lib/api/inventory"
import {
  createPriceList,
  deletePriceList,
  getPriceList,
  listPriceLists,
  replacePriceListItems,
  updatePriceList,
  type PriceList,
} from "@/lib/api/price-lists"
import { normalizeDecimalString, validateDecimal } from "@/lib/decimal"
import { formatMoney } from "@/lib/format"

/** Gestión de listas de precios múltiples (Mayoreo, Menudeo, Preferencial) y sus precios por variante. */
export function CatalogPriceLists() {
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canCreate = hasPermission("catalog:create")
  const canUpdate = hasPermission("catalog:update")
  const canDelete = hasPermission("catalog:delete")

  const [reloadToken, setReloadToken] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<PriceList | null>(null)
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [active, setActive] = useState(true)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [pendingDelete, setPendingDelete] = useState<PriceList | null>(null)

  const [itemsTarget, setItemsTarget] = useState<PriceList | null>(null)
  const [draftItems, setDraftItems] = useState<
    Array<{ variantId: string; price: string }>
  >([])
  const [newVariantId, setNewVariantId] = useState("")
  const [newPrice, setNewPrice] = useState("")
  const [itemsError, setItemsError] = useState<string | null>(null)
  const [itemsLoading, setItemsLoading] = useState(false)
  const [itemsSaving, setItemsSaving] = useState(false)

  const loadLists = useCallback(
    (signal: AbortSignal) => listPriceLists({}, signal),
    [],
  )
  const listsResource = useAsyncResource(`price-lists|${reloadToken}`, loadLists)

  const loadVariants = useCallback(
    (signal: AbortSignal) => loadVariantCatalog(signal),
    [],
  )
  const variantsResource = useAsyncResource("price-lists-variants", loadVariants)
  const variantEntries = useMemo<VariantCatalogEntry[]>(
    () => (variantsResource.status === "ready" ? variantsResource.data : []),
    [variantsResource],
  )
  const variantMap = useMemo(() => {
    const map = new Map<string, VariantCatalogEntry>()
    for (const entry of variantEntries) {
      map.set(entry.variantId, entry)
    }
    return map
  }, [variantEntries])

  function reload() {
    setReloadToken((c) => c + 1)
  }

  function openCreateDialog() {
    setEditing(null)
    setCode("")
    setName("")
    setDescription("")
    setActive(true)
    setFormError(null)
    setFormOpen(true)
  }

  function openEditDialog(list: PriceList) {
    setEditing(list)
    setCode(list.code)
    setName(list.name)
    setDescription(list.description ?? "")
    setActive(list.active)
    setFormError(null)
    setFormOpen(true)
  }

  async function handleSaveList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    if (code.trim() === "" || name.trim() === "") {
      setFormError("Código y nombre son obligatorios.")
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() === "" ? null : description.trim(),
        active,
      }
      if (editing) {
        await updatePriceList(editing.id, payload)
        toast.success("Lista de precios actualizada.")
      } else {
        await createPriceList(payload)
        toast.success("Lista de precios creada.")
      }
      setFormOpen(false)
      reload()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function openItemsDialog(list: PriceList) {
    setItemsTarget(list)
    setItemsError(null)
    setNewVariantId("")
    setNewPrice("")
    setItemsLoading(true)
    try {
      const detail = await getPriceList(list.id)
      setDraftItems(
        detail.items.map((item) => ({
          variantId: item.variantId,
          price: item.price,
        })),
      )
    } catch (err) {
      setItemsError(getErrorMessage(err))
      setDraftItems([])
    } finally {
      setItemsLoading(false)
    }
  }

  function handleAddDraftItem() {
    if (newVariantId === "") {
      setItemsError("Selecciona una variante.")
      return
    }
    const priceErr = validateDecimal(newPrice, "amount")
    if (priceErr !== null) {
      setItemsError(priceErr)
      return
    }
    const normalized = normalizeDecimalString(newPrice)
    setItemsError(null)
    setDraftItems((current) => {
      const exists = current.some((i) => i.variantId === newVariantId)
      if (exists) {
        return current.map((i) =>
          i.variantId === newVariantId ? { ...i, price: normalized } : i,
        )
      }
      return [...current, { variantId: newVariantId, price: normalized }]
    })
    setNewVariantId("")
    setNewPrice("")
  }

  async function handleSaveItems() {
    if (!itemsTarget || itemsSaving) return
    setItemsSaving(true)
    setItemsError(null)
    try {
      await replacePriceListItems(itemsTarget.id, draftItems)
      toast.success(`Precios de "${itemsTarget.name}" guardados.`)
      setItemsTarget(null)
      reload()
    } catch (err) {
      setItemsError(getErrorMessage(err))
    } finally {
      setItemsSaving(false)
    }
  }

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Listas de precios</CardTitle>
        {canCreate ? (
          <CardAction>
            <Button size="lg" variant="primary" onClick={openCreateDialog}>
              <Plus className="size-4" aria-hidden="true" />
              Nueva lista
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>

      <CardContent>
        {listsResource.status === "loading" ? (
          <div className="h-32 rounded-lg bg-surface-muted" />
        ) : listsResource.status === "error" ? (
          <ErrorState message={listsResource.message} onRetry={reload} />
        ) : listsResource.data.length === 0 ? (
          <EmptyState
            icon={Tag}
            title="Sin listas de precios"
            description="Crea listas como Mayoreo o Preferencial para asignar tarifas especiales por cliente o en caja."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead className="text-right">Variantes con tarifa</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {listsResource.data.map((list) => (
                <TableRow key={list.id}>
                  <TableCell className="font-mono text-sm font-semibold text-foreground">
                    {list.code}
                  </TableCell>
                  <TableCell className="text-sm">
                    <div className="flex flex-col">
                      <span className="font-semibold text-foreground">
                        {list.name}
                      </span>
                      {list.description ? (
                        <span className="text-xs text-text-secondary">
                          {list.description}
                        </span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="amount text-sm text-foreground">
                    {list.itemsCount}
                  </TableCell>
                  <TableCell>
                    <Badge variant={list.active ? "success" : "neutral"}>
                      {list.active ? "Activa" : "Inactiva"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        onClick={() => openItemsDialog(list)}
                      >
                        <ListChecks className="size-4" aria-hidden="true" />
                        Precios ({list.itemsCount})
                      </Button>
                      {canUpdate ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="lg"
                          onClick={() => openEditDialog(list)}
                          aria-label={`Editar ${list.name}`}
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </Button>
                      ) : null}
                      {canDelete ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="lg"
                          onClick={() => setPendingDelete(list)}
                          aria-label={`Eliminar ${list.name}`}
                        >
                          <Trash2 className="size-4 text-danger" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {/* Diálogo crear/editar lista */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Editar lista de precios" : "Nueva lista de precios"}
            </DialogTitle>
            <DialogDescription>
              Define el nombre y código identificador de la tarifa.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveList} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="pl-code">Código</Label>
              <Input
                id="pl-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="MAYOREO"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="pl-name">Nombre</Label>
              <Input
                id="pl-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Precio Mayoreo"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="pl-desc">Descripción (opcional)</Label>
              <Input
                id="pl-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Para clientes mayoristas"
              />
            </div>
            <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
              <Label htmlFor="pl-active">Lista activa</Label>
              <Switch
                id="pl-active"
                checked={active}
                onCheckedChange={setActive}
              />
            </div>
            {formError ? <FieldError>{formError}</FieldError> : null}
            <DialogFooter>
              <DialogClose disabled={saving}>Cancelar</DialogClose>
              <Button type="submit" variant="primary" size="lg" disabled={saving}>
                {saving ? "Guardando..." : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Diálogo de precios por variante */}
      <Dialog
        open={itemsTarget !== null}
        onOpenChange={(next) => {
          if (!next && !itemsSaving) setItemsTarget(null)
        }}
      >
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>
              Precios de {itemsTarget?.name ?? ""}
            </DialogTitle>
            <DialogDescription>
              Las variantes que no estén en esta lista conservarán su precio base.
            </DialogDescription>
          </DialogHeader>

          {itemsLoading ? (
            <div className="h-32 rounded-lg bg-surface-muted" />
          ) : (
            <div className="flex flex-col gap-4">
              {canUpdate ? (
                <div className="grid items-end gap-3 rounded-lg border border-border bg-surface-muted p-4 sm:grid-cols-[1fr_140px_auto]">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="pl-variant-picker">Variante</Label>
                    <VariantPicker
                      id="pl-variant-picker"
                      entries={variantEntries}
                      value={newVariantId}
                      onChange={setNewVariantId}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="pl-variant-price">Precio</Label>
                    <Input
                      id="pl-variant-price"
                      inputMode="decimal"
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={handleAddDraftItem}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Agregar
                  </Button>
                </div>
              ) : null}

              {itemsError ? <FieldError>{itemsError}</FieldError> : null}

              {draftItems.length === 0 ? (
                <p className="py-4 text-center text-sm text-text-secondary">
                  Aún no hay precios específicos configurados en esta lista.
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Producto / Variante</TableHead>
                        <TableHead className="text-right">Precio especial</TableHead>
                        {canUpdate ? (
                          <TableHead className="text-right">Quitar</TableHead>
                        ) : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {draftItems.map((item) => {
                        const info = variantMap.get(item.variantId)
                        return (
                          <TableRow key={item.variantId}>
                            <TableCell className="text-sm">
                              {info
                                ? `${info.productName} · ${info.variantName} (${info.variantSku})`
                                : item.variantId}
                            </TableCell>
                            <TableCell className="amount text-sm font-semibold text-foreground">
                              {formatMoney(item.price)}
                            </TableCell>
                            {canUpdate ? (
                              <TableCell className="text-right">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="lg"
                                  onClick={() =>
                                    setDraftItems((curr) =>
                                      curr.filter(
                                        (r) => r.variantId !== item.variantId,
                                      ),
                                    )
                                  }
                                  aria-label="Quitar variante"
                                >
                                  <Trash2 className="size-4 text-danger" aria-hidden="true" />
                                </Button>
                              </TableCell>
                            ) : null}
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <DialogClose disabled={itemsSaving}>Cerrar</DialogClose>
            {canUpdate ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={itemsLoading || itemsSaving}
                onClick={handleSaveItems}
              >
                {itemsSaving ? "Guardando..." : "Guardar precios"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {canDelete && pendingDelete !== null ? (
        <ConfirmDeleteDialog
          title="Eliminar lista de precios"
          description={`Se eliminará "${pendingDelete.name}" (${pendingDelete.code}). Los clientes que la tenían asignada volverán a precio base.`}
          confirmLabel="Eliminar lista"
          onConfirm={async () => {
            await deletePriceList(pendingDelete.id)
            toast.success("Lista de precios eliminada.")
            reload()
          }}
          onOpenChange={(next) => {
            if (!next) setPendingDelete(null)
          }}
        />
      ) : null}
    </Card>
  )
}
