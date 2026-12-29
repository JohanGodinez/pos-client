"use client"

import { useState } from "react"
import { Award, Tags } from "lucide-react"
import { AppShell } from "@/components/pos/layout/app-shell"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { CatalogPriceLists } from "@/components/pos/catalog/catalog-price-lists"
import { CatalogProducts } from "@/components/pos/catalog/catalog-products"
import { CatalogTaxonomy } from "@/components/pos/catalog/catalog-taxonomy"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"
import type { TaxonomyValues } from "@/components/pos/catalog/taxonomy-dialog"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  createBrand,
  createCategory,
  deleteBrand,
  deleteCategory,
  listBrands,
  listCategories,
  updateBrand,
  updateCategory,
  type Brand,
  type BrandInput,
  type Category,
  type CategoryInput,
} from "@/lib/api/catalog"

const loadCategories = (search: string, signal: AbortSignal) =>
  listCategories({ search }, signal)

/** Listado completo sin filtro, para las opciones de categoría padre. */
const loadAllCategories = (signal: AbortSignal) => listCategories({}, signal)

const loadBrands = (search: string, signal: AbortSignal) =>
  listBrands({ search }, signal)

const getCategoryParentId = (category: Category) => category.parentId

function toCategoryInput(values: TaxonomyValues): CategoryInput {
  return {
    name: values.name,
    code: values.code,
    parentId: values.parentId,
    active: values.active,
  }
}

function toBrandInput(values: TaxonomyValues): BrandInput {
  return {
    name: values.name,
    code: values.code,
    active: values.active,
  }
}

function fromCategory(category: Category): TaxonomyValues {
  return {
    name: category.name,
    code: category.code,
    active: category.active,
    parentId: category.parentId,
  }
}

function fromBrand(brand: Brand): TaxonomyValues {
  return {
    name: brand.name,
    code: brand.code,
    active: brand.active,
    parentId: null,
  }
}

function CatalogWorkspace() {
  const { hasPermission } = useAuth()
  const [tab, setTab] = useState("productos")

  if (!hasPermission("catalog:read")) {
    return (
      <RestrictedAccess description="No tienes permisos para consultar el catálogo de productos, categorías y marcas." />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl leading-7 font-semibold text-foreground">
        Catálogo
      </h1>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="productos">Productos</TabsTrigger>
          <TabsTrigger value="precios">Listas de precios</TabsTrigger>
          <TabsTrigger value="categorias">Categorías</TabsTrigger>
          <TabsTrigger value="marcas">Marcas</TabsTrigger>
        </TabsList>

        <TabsContent value="productos">
          <CatalogProducts />
        </TabsContent>

        <TabsContent value="precios">
          <CatalogPriceLists />
        </TabsContent>

        <TabsContent value="categorias">
          <CatalogTaxonomy<Category, CategoryInput>
            title="Categorías"
            singular="categoría"
            icon={Tags}
            load={loadCategories}
            loadAll={loadAllCategories}
            getParentId={getCategoryParentId}
            create={createCategory}
            update={updateCategory}
            remove={deleteCategory}
            toInput={toCategoryInput}
            fromItem={fromCategory}
            showParent
          />
        </TabsContent>

        <TabsContent value="marcas">
          <CatalogTaxonomy<Brand, BrandInput>
            title="Marcas"
            singular="marca"
            icon={Award}
            load={loadBrands}
            create={createBrand}
            update={updateBrand}
            remove={deleteBrand}
            toInput={toBrandInput}
            fromItem={fromBrand}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default function CatalogoPage() {
  return (
    <AppShell activeId="catalogo">
      <CatalogWorkspace />
    </AppShell>
  )
}
