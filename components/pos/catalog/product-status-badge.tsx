import { Archive, CircleCheck, Clock, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import type { ProductStatus } from "@/lib/api/catalog"

const STATUS: Record<
  ProductStatus,
  { label: string; variant: "success" | "neutral"; icon: LucideIcon }
> = {
  active: { label: "Activo", variant: "success", icon: CircleCheck },
  draft: { label: "Borrador", variant: "neutral", icon: Clock },
  archived: { label: "Archivado", variant: "neutral", icon: Archive },
}

/**
 * Estado de un producto: el color nunca va solo, siempre lleva texto y un
 * icono de 16 px (`DESIGN.md`, sección 2).
 */
export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  const { label, variant, icon: Icon } = STATUS[status]

  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  )
}
