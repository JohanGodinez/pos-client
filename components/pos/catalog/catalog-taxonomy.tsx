"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Pencil, Plus, Trash2, type LucideIcon } from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAsyncResource } from "@/hooks/use-async-resource"
import { ConfirmDeleteDialog } from "@/components/pos/shared/confirm-delete-dialog"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { SearchField } from "@/components/pos/shared/search-field"
import {
  TaxonomyDialog,
  type TaxonomyOption,
  type TaxonomyValues,
} from "./taxonomy-dialog"

/** Forma mínima de una categoría o una marca en el listado. */
export interface TaxonomyItem {
  id: string
  name: string
  code: string
  active: boolean
}

const SKELETON_ROWS = [0, 1, 2, 3]
const SEARCH_DELAY_MS = 300

const EMPTY_VALUES: TaxonomyValues = {
  name: "",
  code: "",
  active: true,
  parentId: null,
}

/**
 * Listado de categorías o marcas: tabla simple (nombre, código, activo,
 * acciones) con alta y edición en diálogo y borrado con confirmación.
 *
 * Si el servidor responde 409 al borrar, el mensaje se muestra en el diálogo
 * de confirmación y la fila no desaparece.
 */
export function CatalogTaxonomy<TItem extends TaxonomyItem, TInput>({
  title,
  singular,
  icon: Icon,
  load,
  loadAll,
  getParentId,
  create,
  update,
  remove,
  toInput,
  fromItem,
  showParent = false,
}: {
  title: string
  /** Singular en minúsculas: "categoría" o "marca". */
  singular: string
  icon: LucideIcon
  /** `load` debe ser estable: se memoiza con `search` dentro del componente. */
  load: (
    search: string,
    signal: AbortSignal,
  ) => Promise<{ items: TItem[]; total: number }>
  /**
   * Listado completo sin filtro de búsqueda, para las opciones de categoría
   * padre. Se carga una sola vez (clave fija). Debe ser estable.
   */
  loadAll?: (signal: AbortSignal) => Promise<{ items: TItem[]; total: number }>
  /** Padre de cada elemento; solo se usa con `showParent`. */
  getParentId?: (item: TItem) => string | null
  create: (input: TInput) => Promise<unknown>
  update: (id: string, input: TInput) => Promise<unknown>
  remove: (id: string) => Promise<void>
  toInput: (values: TaxonomyValues) => TInput
  fromItem: (item: TItem) => TaxonomyValues
  /** Muestra el selector de categoría padre (solo categorías). */
  showParent?: boolean
}) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission("catalog:create")
  const canUpdate = hasPermission("catalog:update")
  const canDelete = hasPermission("catalog:delete")
  const showActions = canUpdate || canDelete

  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [reloadToken, setReloadToken] = useState(0)
  const [dialogItem, setDialogItem] = useState<TItem | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogSession, setDialogSession] = useState(0)
  const [pendingDelete, setPendingDelete] = useState<TItem | null>(null)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (searchTimer.current !== null) {
        clearTimeout(searchTimer.current)
      }
    },
    [],
  )

  const loadItems = useCallback(
    (signal: AbortSignal) => load(search, signal),
    [load, search],
  )
  const resource = useAsyncResource(`${search}|${reloadToken}`, loadItems)

  // Listado completo (sin el filtro de búsqueda) con clave fija: alimenta las
  // opciones de categoría padre.
  const loadAllItems = useCallback(
    (signal: AbortSignal) =>
      loadAll === undefined
        ? Promise.resolve({ items: [] as TItem[], total: 0 })
        : loadAll(signal),
    [loadAll],
  )
  const allResource = useAsyncResource("all", loadAllItems)

  function handleSearchChange(value: string) {
    setSearchInput(value)
    if (searchTimer.current !== null) {
      clearTimeout(searchTimer.current)
    }
    searchTimer.current = setTimeout(() => {
      setSearch(value)
    }, SEARCH_DELAY_MS)
  }

  function openDialog(item: TItem | null) {
    setDialogItem(item)
    setDialogSession((current) => current + 1)
    setDialogOpen(true)
  }

  function reload() {
    setReloadToken((current) => current + 1)
  }

  const items = resource.status === "ready" ? resource.data.items : []
  const allItems = useMemo(
    () => (allResource.status === "ready" ? allResource.data.items : []),
    [allResource],
  )

  // Al editar, la propia categoría y todos sus descendientes quedan fuera de
  // las opciones: así no se crean ciclos ni reparentados involuntarios.
  const excludedIds = useMemo(() => {
    const excluded = new Set<string>()
    if (dialogItem === null || getParentId === undefined) {
      return excluded
    }

    excluded.add(dialogItem.id)
    let grew = true
    while (grew) {
      grew = false
      for (const item of allItems) {
        const parentId = getParentId(item)
        if (
          parentId !== null &&
          excluded.has(parentId) &&
          !excluded.has(item.id)
        ) {
          excluded.add(item.id)
          grew = true
        }
      }
    }

    return excluded
  }, [allItems, dialogItem, getParentId])

  const parentOptions: TaxonomyOption[] = showParent
    ? allItems
        .filter((item) => !excludedIds.has(item.id))
        .map((item) => ({ id: item.id, name: item.name }))
    : []

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {canCreate ? (
          <CardAction>
            <Button
              size="lg"
              variant={
                dialogOpen || pendingDelete !== null ? "secondary" : "primary"
              }
              onClick={() => openDialog(null)}
            >
              <Plus className="size-4" aria-hidden="true" />
              Nueva {singular}
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="max-w-[480px]">
          <SearchField
            id={`${singular}-search`}
            label={`Buscar ${title.toLowerCase()}`}
            placeholder={`Buscar ${singular}`}
            value={searchInput}
            onChange={handleSearchChange}
          />
        </div>

        {resource.status === "loading" ? (
          <Table aria-busy="true">
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Código</TableHead>
                <TableHead>Activo</TableHead>
                {showActions ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {SKELETON_ROWS.map((row) => (
                <TableRow key={row}>
                  <TableCell>
                    <div className="h-4 w-40 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-24 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-6 w-16 rounded-full bg-surface-muted" />
                  </TableCell>
                  {showActions ? (
                    <TableCell className="text-right">
                      <div className="ml-auto h-4 w-20 rounded-sm bg-surface-muted" />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : resource.status === "error" ? (
          <ErrorState message={resource.message} onRetry={reload} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Icon}
            title={`Sin ${title.toLowerCase()}`}
            description={`Todavía no hay ninguna ${singular} que coincida con la búsqueda.`}
            action={
              canCreate ? (
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => openDialog(null)}
                >
                  Nueva {singular}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Código</TableHead>
                <TableHead>Activo</TableHead>
                {showActions ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-sm">{item.name}</TableCell>
                  <TableCell className="font-mono text-sm">
                    {item.code}
                  </TableCell>
                  <TableCell>
                    {item.active ? (
                      <Badge variant="success">Sí</Badge>
                    ) : (
                      <Badge variant="neutral">No</Badge>
                    )}
                  </TableCell>
                  {showActions ? (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {canUpdate ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar ${item.name}`}
                            onClick={() => openDialog(item)}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Eliminar ${item.name}`}
                            onClick={() => setPendingDelete(item)}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {(dialogItem === null ? canCreate : canUpdate) ? (
        <TaxonomyDialog
          key={dialogSession}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          title={
            dialogItem === null ? `Nueva ${singular}` : `Editar ${singular}`
          }
          description={
            dialogItem === null
              ? `La ${singular} estará disponible al guardar.`
              : `Los cambios se guardan en el servidor.`
          }
          submitLabel={
            dialogItem === null ? `Crear ${singular}` : `Guardar ${singular}`
          }
          initial={dialogItem === null ? EMPTY_VALUES : fromItem(dialogItem)}
          parentOptions={showParent ? parentOptions : undefined}
          toInput={toInput}
          onSubmit={async (input) => {
            if (dialogItem === null) {
              await create(input)
            } else {
              await update(dialogItem.id, input)
            }
            reload()
          }}
        />
      ) : null}

      {canDelete && pendingDelete !== null ? (
        <ConfirmDeleteDialog
          title={`Eliminar ${singular}`}
          description={`Se eliminará "${pendingDelete.name}". Si tiene productos asociados, el servidor no permitirá el borrado.`}
          confirmLabel={`Eliminar ${singular}`}
          onConfirm={async () => {
            await remove(pendingDelete.id)
            reload()
          }}
          onOpenChange={(next) => {
            if (!next) {
              setPendingDelete(null)
            }
          }}
        />
      ) : null}
    </Card>
  )
}
