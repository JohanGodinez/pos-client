import {
  AlertTriangle,
  Ban,
  CircleCheck,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import type { SaleStatus } from "@/lib/api/sales"

const SALE_STATUS_CONFIG: Record<
  SaleStatus,
  {
    label: string
    variant: "success" | "warning" | "danger"
    icon: LucideIcon
  }
> = {
  completed: {
    label: "Completada",
    variant: "success",
    icon: CircleCheck,
  },
  pending_review: {
    label: "Pendiente de revisión",
    variant: "warning",
    icon: AlertTriangle,
  },
  voided: {
    label: "Anulada",
    variant: "danger",
    icon: Ban,
  },
}

/**
 * Badge semántico para el estado real de venta devuelto por `pos-api`
 * (`completed`, `pending_review`, `voided`). Siempre incluye icono y texto
 * (`DESIGN.md`, sección 2).
 */
export function SaleRecordStatusBadge({ status }: { status: SaleStatus }) {
  const { label, variant, icon: Icon } = SALE_STATUS_CONFIG[status]

  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  )
}
