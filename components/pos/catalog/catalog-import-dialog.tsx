"use client"

import { useMemo, useState } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  createProduct,
  type Brand,
  type Category,
  type ProductInput,
  type ProductStatus,
} from "@/lib/api/catalog"
import { getErrorMessage } from "@/lib/api/client"
import { downloadCsv, parseCsv } from "@/lib/csv"
import { useToast } from "@/components/pos/layout/toast-provider"

interface ParsedImportRow {
  rowNumber: number
  input: ProductInput
  validationError: string | null
}

interface ImportReport {
  imported: number
  failed: Array<{ rowNumber: number; sku: string; message: string }>
}

const TEMPLATE_HEADERS = [
  "sku",
  "nombre",
  "precio_base",
  "costo",
  "impuesto",
  "unidad",
  "categoria_codigo",
  "marca_codigo",
  "estado",
  "descripcion",
] as const

const TEMPLATE_EXAMPLE_ROWS = [
  [
    "CAF-250",
    "Café molido 250g",
    "120.00",
    "75.00",
    "15.00",
    "unidad",
    "",
    "",
    "active",
    "Ejemplo de producto importado",
  ],
]

const DECIMAL_RE = /^\d+(?:\.\d{1,2})?$/

function normalizeDecimal(raw: string, fallback: string): string | null {
  const trimmed = raw.trim()
  if (trimmed === "") return fallback
  if (!DECIMAL_RE.test(trimmed)) return null
  const [intPart, fracPart = ""] = trimmed.split(".")
  return `${intPart}.${fracPart.padEnd(2, "0")}`
}

function normalizeStatus(raw: string): ProductStatus | null {
  const value = raw.trim().toLowerCase()
  if (value === "" || value === "active" || value === "activo") return "active"
  if (value === "draft" || value === "borrador") return "draft"
  if (value === "archived" || value === "archivado") return "archived"
  return null
}

/** Diálogo para importar productos masivamente desde un archivo CSV. */
export function CatalogImportDialog({
  open,
  onOpenChange,
  categories,
  brands,
  onImported,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: readonly Category[]
  brands: readonly Brand[]
  onImported: () => void
}) {
  const toast = useToast()
  const [fileName, setFileName] = useState<string | null>(null)
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([])
  const [parseError, setParseError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [report, setReport] = useState<ImportReport | null>(null)

  const categoryByCode = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of categories) {
      map.set(item.code.trim().toUpperCase(), item.id)
    }
    return map
  }, [categories])

  const brandByCode = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of brands) {
      map.set(item.code.trim().toUpperCase(), item.id)
    }
    return map
  }, [brands])

  const validRows = useMemo(
    () => parsedRows.filter((row) => row.validationError === null),
    [parsedRows],
  )

  function handleDownloadTemplate() {
    downloadCsv(
      "plantilla-productos.csv",
      TEMPLATE_HEADERS,
      TEMPLATE_EXAMPLE_ROWS,
    )
    toast.info("Plantilla CSV descargada.")
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    setReport(null)
    setParseError(null)
    if (!file) {
      setFileName(null)
      setParsedRows([])
      return
    }

    setFileName(file.name)
    try {
      const text = await file.text()
      const matrix = parseCsv(text)
      if (matrix.length < 2) {
        setParseError(
          "El archivo debe incluir una fila de encabezados y al menos una fila de datos.",
        )
        setParsedRows([])
        return
      }

      const headers = matrix[0].map((h) => h.trim().toLowerCase())
      const idx = (name: string) => headers.indexOf(name)
      const skuIdx = idx("sku")
      const nameIdx = idx("nombre")
      const priceIdx = idx("precio_base")

      if (skuIdx === -1 || nameIdx === -1 || priceIdx === -1) {
        setParseError(
          "Faltan columnas obligatorias: sku, nombre, precio_base. Descarga la plantilla para ver el formato.",
        )
        setParsedRows([])
        return
      }

      const costIdx = idx("costo")
      const taxIdx = idx("impuesto")
      const unitIdx = idx("unidad")
      const catIdx = idx("categoria_codigo")
      const brandIdx = idx("marca_codigo")
      const statusIdx = idx("estado")
      const descIdx = idx("descripcion")

      const rows: ParsedImportRow[] = matrix.slice(1).map((cells, offset) => {
        const rowNumber = offset + 2
        const get = (i: number) => (i >= 0 ? (cells[i] ?? "").trim() : "")

        const sku = get(skuIdx)
        const name = get(nameIdx)
        const basePrice = normalizeDecimal(get(priceIdx), "")
        const cost = normalizeDecimal(get(costIdx), "0.00")
        const taxRate = normalizeDecimal(get(taxIdx), "0.00")
        const unit = get(unitIdx) || "unidad"
        const status = normalizeStatus(get(statusIdx))
        const catCode = get(catIdx).toUpperCase()
        const brandCode = get(brandIdx).toUpperCase()
        const description = get(descIdx) || null

        const errors: string[] = []
        if (sku === "") errors.push("SKU obligatorio")
        if (name === "") errors.push("Nombre obligatorio")
        if (basePrice === null || basePrice === "") {
          errors.push("Precio base inválido")
        }
        if (cost === null) errors.push("Costo inválido")
        if (taxRate === null) errors.push("Impuesto inválido")
        if (status === null) errors.push("Estado inválido")

        const categoryId =
          catCode === "" ? null : (categoryByCode.get(catCode) ?? null)
        if (catCode !== "" && categoryId === null) {
          errors.push(`Categoría '${catCode}' no encontrada`)
        }
        const brandId =
          brandCode === "" ? null : (brandByCode.get(brandCode) ?? null)
        if (brandCode !== "" && brandId === null) {
          errors.push(`Marca '${brandCode}' no encontrada`)
        }

        return {
          rowNumber,
          input: {
            sku,
            name,
            description,
            categoryId,
            brandId,
            status: status ?? "active",
            basePrice: basePrice ?? "0.00",
            cost: cost ?? "0.00",
            taxRate: taxRate ?? "0.00",
            unit,
            trackLots: false,
            trackSerials: false,
          },
          validationError: errors.length > 0 ? errors.join(" · ") : null,
        }
      })

      setParsedRows(rows)
    } catch (err) {
      setParseError(getErrorMessage(err))
      setParsedRows([])
    }
  }

  async function handleImport() {
    if (validRows.length === 0 || importing) return
    setImporting(true)
    setReport(null)

    let imported = 0
    const failed: ImportReport["failed"] = []

    for (const row of validRows) {
      try {
        await createProduct(row.input)
        imported += 1
      } catch (err) {
        failed.push({
          rowNumber: row.rowNumber,
          sku: row.input.sku,
          message: getErrorMessage(err),
        })
      }
    }

    setImporting(false)
    setReport({ imported, failed })

    if (imported > 0) {
      onImported()
      if (failed.length === 0) {
        toast.success(`Se importaron ${imported} productos correctamente.`)
      } else {
        toast.warning(
          `Se importaron ${imported} productos; ${failed.length} fallaron.`,
        )
      }
    } else if (failed.length > 0) {
      toast.error("No se pudo importar ningún producto. Revisa el detalle.")
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!importing) {
          onOpenChange(next)
        }
      }}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="size-5 text-primary" aria-hidden="true" />
            Importar productos desde CSV
          </DialogTitle>
          <DialogDescription>
            Carga un archivo CSV con columnas{" "}
            <span className="font-mono">sku, nombre, precio_base</span>{" "}
            (obligatorias) y opcionalmente costo, impuesto, unidad,
            categoria_codigo, marca_codigo, estado y descripcion.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted p-4">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-foreground">
                1. Selecciona un archivo CSV
              </span>
              <span className="text-xs text-text-secondary">
                {fileName ? `Archivo cargado: ${fileName}` : "Codificación UTF-8 separada por comas."}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={handleDownloadTemplate}
              >
                <Download className="size-4" aria-hidden="true" />
                Descargar plantilla
              </Button>
              <label className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
                <Upload className="size-4" aria-hidden="true" />
                Elegir CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  disabled={importing}
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {parseError !== null ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-md border border-danger bg-danger-tint px-3 py-2 text-sm text-danger"
            >
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              <span>{parseError}</span>
            </div>
          ) : null}

          {report !== null ? (
            <div
              role="status"
              className="flex flex-col gap-2 rounded-lg border border-border bg-surface-muted p-4 text-sm"
            >
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="success">
                  <CheckCircle2 aria-hidden="true" />
                  {report.imported} importados
                </Badge>
                {report.failed.length > 0 ? (
                  <Badge variant="danger">
                    <AlertCircle aria-hidden="true" />
                    {report.failed.length} con error
                  </Badge>
                ) : null}
              </div>
              {report.failed.length > 0 ? (
                <ul className="mt-1 flex max-h-36 flex-col gap-1 overflow-y-auto text-xs text-danger">
                  {report.failed.map((item) => (
                    <li key={`${item.rowNumber}-${item.sku}`}>
                      Fila {item.rowNumber} ({item.sku}): {item.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {parsedRows.length > 0 ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-foreground">
                  Vista previa ({parsedRows.length} filas)
                </span>
                <span className="text-text-secondary tabular-nums">
                  {validRows.length} válidas ·{" "}
                  {parsedRows.length - validRows.length} con errores de formato
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fila</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead>Nombre</TableHead>
                      <TableHead className="text-right">Precio</TableHead>
                      <TableHead>Validación</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsedRows.slice(0, 50).map((row) => (
                      <TableRow key={row.rowNumber}>
                        <TableCell className="text-xs text-text-secondary tabular-nums">
                          {row.rowNumber}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-foreground">
                          {row.input.sku || "—"}
                        </TableCell>
                        <TableCell className="text-sm text-foreground">
                          {row.input.name || "—"}
                        </TableCell>
                        <TableCell className="amount text-sm text-foreground">
                          {row.input.basePrice}
                        </TableCell>
                        <TableCell>
                          {row.validationError === null ? (
                            <Badge variant="success">Lista</Badge>
                          ) : (
                            <span className="text-xs text-danger">
                              {row.validationError}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {parsedRows.length > 50 ? (
                <p className="text-xs text-text-secondary">
                  Mostrando las primeras 50 filas de {parsedRows.length}.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <DialogClose disabled={importing}>Cerrar</DialogClose>
          <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={validRows.length === 0 || importing}
            onClick={handleImport}
          >
            <Upload className="size-4" aria-hidden="true" />
            {importing
              ? "Importando..."
              : `Importar ${validRows.length} ${validRows.length === 1 ? "producto" : "productos"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
