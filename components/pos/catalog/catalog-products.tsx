"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Package,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select } from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAsyncResource } from "@/hooks/use-async-resource"
import {
  deleteProduct,
  listBrands,
  listCategories,
  listProducts,
  type ProductStatus,
  type ProductSummary,
} from "@/lib/api/catalog"
import { formatMoney } from "@/lib/format"
import { CatalogImportDialog } from "./catalog-import-dialog"
import { ConfirmDeleteDialog } from "@/components/pos/shared/confirm-delete-dialog"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { ErrorState } from "@/components/pos/shared/error-state"
import { ProductDialog } from "./product-dialog"
import { ProductStatusBadge } from "./product-status-badge"
import { SearchField } from "@/components/pos/shared/search-field"

const PAGE_SIZE = 20
const SKELETON_ROWS = [0, 1, 2, 3, 4]
const SEARCH_DELAY_MS = 300

/** Listado de productos con filtros, paginación y alta/edición en diálogo. */
export function CatalogProducts() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission("catalog:create")
  const canUpdate = hasPermission("catalog:update")
  const canDelete = hasPermission("catalog:delete")
  const canInspectDetail = canUpdate || canCreate || canDelete
  const showActions = canInspectDetail

  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [brandId, setBrandId] = useState("")
  const [status, setStatus] = useState<"" | ProductStatus>("")
  const [page, setPage] = useState(1)
  const [reloadToken, setReloadToken] = useState(0)
  const [dialogProductId, setDialogProductId] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogSession, setDialogSession] = useState(0)
  const [importOpen, setImportOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<ProductSummary | null>(
    null,
  )
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (searchTimer.current !== null) {
        clearTimeout(searchTimer.current)
      }
    },
    [],
  )

  const loadProducts = useCallback(
    (signal: AbortSignal) =>
      listProducts(
        {
          search,
          categoryId,
          brandId,
          status: status === "" ? undefined : status,
          page,
          pageSize: PAGE_SIZE,
        },
        signal,
      ),
    [search, categoryId, brandId, status, page],
  )
  const products = useAsyncResource(
    `${search}|${categoryId}|${brandId}|${status}|${page}|${reloadToken}`,
    loadProducts,
  )

  const loadCategories = useCallback(
    (signal: AbortSignal) => listCategories({}, signal),
    [],
  )
  const categories = useAsyncResource("categories", loadCategories)

  const loadBrands = useCallback((signal: AbortSignal) => listBrands({}, signal), [])
  const brands = useAsyncResource("brands", loadBrands)

  const categoryItems = categories.status === "ready" ? categories.data.items : []
  const brandItems = brands.status === "ready" ? brands.data.items : []

  function handleSearchChange(value: string) {
    setSearchInput(value)
    if (searchTimer.current !== null) {
      clearTimeout(searchTimer.current)
    }
    searchTimer.current = setTimeout(() => {
      setSearch(value)
      setPage(1)
    }, SEARCH_DELAY_MS)
  }

  function openDialog(id: string | null) {
    setDialogProductId(id)
    setDialogSession((current) => current + 1)
    setDialogOpen(true)
  }

  function reload() {
    setReloadToken((current) => current + 1)
  }

  const total = products.status === "ready" ? products.data.total : 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const firstRow = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const lastRow = Math.min(page * PAGE_SIZE, total)

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Productos</CardTitle>
        {canCreate ? (
          <CardAction className="flex flex-wrap items-center gap-2">
            <Button
              size="lg"
              variant="secondary"
              onClick={() => setImportOpen(true)}
            >
              <Upload className="size-4" aria-hidden="true" />
              Importar CSV
            </Button>
            <Button
              size="lg"
              variant={
                dialogOpen || pendingDelete !== null ? "secondary" : "primary"
              }
              onClick={() => openDialog(null)}
            >
              <Plus className="size-4" aria-hidden="true" />
              Nuevo producto
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="grid items-end gap-4 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="flex flex-col gap-2">
            <SearchField
              id="products-search"
              label="Buscar productos"
              placeholder="Buscar por SKU o nombre"
              value={searchInput}
              onChange={handleSearchChange}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="products-filter-category">Categoría</Label>
            <Select
              id="products-filter-category"
              className="h-12"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Todas</option>
              {categoryItems.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="products-filter-brand">Marca</Label>
            <Select
              id="products-filter-brand"
              className="h-12"
              value={brandId}
              onChange={(event) => {
                setBrandId(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Todas</option>
              {brandItems.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="products-filter-status">Estado</Label>
            <Select
              id="products-filter-status"
              className="h-12"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as "" | ProductStatus)
                setPage(1)
              }}
            >
              <option value="">Todos</option>
              <option value="active">Activo</option>
              <option value="draft">Borrador</option>
              <option value="archived">Archivado</option>
            </Select>
          </div>
        </div>

        {products.status === "loading" ? (
          <Table aria-busy="true">
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Categoría / Marca</TableHead>
                <TableHead className="text-right">Precio base</TableHead>
                <TableHead>Estado</TableHead>
                {showActions ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {SKELETON_ROWS.map((row) => (
                <TableRow key={row}>
                  <TableCell>
                    <div className="h-4 w-24 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-48 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-4 w-32 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell className="amount">
                    <div className="ml-auto h-4 w-16 rounded-sm bg-surface-muted" />
                  </TableCell>
                  <TableCell>
                    <div className="h-6 w-20 rounded-full bg-surface-muted" />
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
        ) : products.status === "error" ? (
          <ErrorState message={products.message} onRetry={reload} />
        ) : products.data.items.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Sin productos"
            description="No hay productos que coincidan con los filtros seleccionados."
            action={
              canCreate ? (
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => openDialog(null)}
                >
                  Nuevo producto
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Categoría / Marca</TableHead>
                <TableHead className="text-right">Precio base</TableHead>
                <TableHead>Estado</TableHead>
                {showActions ? (
                  <TableHead className="text-right">Acciones</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.data.items.map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="font-mono text-sm">
                    {product.sku}
                  </TableCell>
                  <TableCell className="text-sm">{product.name}</TableCell>
                  <TableCell className="text-sm text-text-secondary">
                    {categoryItems.find(
                      (category) => category.id === product.categoryId,
                    )?.name ?? "—"}{" "}
                    /{" "}
                    {brandItems.find((brand) => brand.id === product.brandId)
                      ?.name ?? "—"}
                  </TableCell>
                  <TableCell className="amount">
                    {formatMoney(product.basePrice)}
                  </TableCell>
                  <TableCell>
                    <ProductStatusBadge status={product.status} />
                  </TableCell>
                  {showActions ? (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {canUpdate ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar ${product.name}`}
                            onClick={() => openDialog(product.id)}
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                        ) : canInspectDetail ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Ver detalle de ${product.name}`}
                            onClick={() => openDialog(product.id)}
                          >
                            <Eye className="size-4" aria-hidden="true" />
                          </Button>
                        ) : null}
                        {canDelete ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Eliminar ${product.name}`}
                            onClick={() => setPendingDelete(product)}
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

        {products.status === "ready" && products.data.total > 0 ? (
          <div className="flex min-h-12 items-center justify-between gap-4 border-t border-border px-3 py-2">
            <p className="text-sm leading-5 text-text-secondary tabular-nums">
              Mostrando {firstRow}–{lastRow} de {products.data.total}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Anterior
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={page >= totalPages}
                onClick={() =>
                  setPage((current) => Math.min(totalPages, current + 1))
                }
              >
                Siguiente
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>

      {canCreate ? (
        <CatalogImportDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          categories={categoryItems}
          brands={brandItems}
          onImported={reload}
        />
      ) : null}

      {(dialogProductId === null ? canCreate : canInspectDetail) ? (
        <ProductDialog
          key={dialogSession}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          productId={dialogProductId}
          categories={categoryItems}
          brands={brandItems}
          onSaved={reload}
        />
      ) : null}

      {canDelete && pendingDelete !== null ? (
        <ConfirmDeleteDialog
          title="Eliminar producto"
          description={`Se eliminará "${pendingDelete.name}" (${pendingDelete.sku}) y sus variantes y códigos de barras. Esta acción no se puede deshacer.`}
          confirmLabel="Eliminar producto"
          onConfirm={async () => {
            await deleteProduct(pendingDelete.id)
            // Si era el último registro de la última página, se vuelve a la
            // página anterior para no mostrar un contador incoherente.
            const isLastRowOfPage =
              products.status === "ready" &&
              products.data.items.length === 1 &&
              page > 1
            if (isLastRowOfPage) {
              setPage((current) => Math.max(1, current - 1))
            }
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
