import { CircleCheck, Clock, RotateCcw, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { RecentSale } from "@/lib/mock";

type SaleStatus = RecentSale["status"];

const STATUS: Record<
  SaleStatus,
  { label: string; variant: "success" | "warning" | "danger"; icon: LucideIcon }
> = {
  completed: { label: "Completada", variant: "success", icon: CircleCheck },
  pending_sync: {
    label: "Pendiente de sincronizar",
    variant: "warning",
    icon: Clock,
  },
  refunded: { label: "Devuelta", variant: "danger", icon: RotateCcw },
};

/**
 * Estado de una venta: el color nunca va solo, siempre lleva texto y un icono
 * de 12 px (`DESIGN.md`, sección 2).
 */
export function StatusBadge({ status }: { status: SaleStatus }) {
  const { label, variant, icon: Icon } = STATUS[status];

  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  );
}
