import { AlertCircle, AlertTriangle, CircleCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { compareDecimals } from "@/lib/decimal"

/**
 * Badge semántico para la diferencia de arqueo (`closingAmount - expectedAmount`)
 * según `DESIGN.md`, sección 7: éxito si es 0, atención si falta, error si sobra.
 */
export function CashDifferenceBadge({ difference }: { difference: string }) {
  const comparison = compareDecimals(difference, "0")

  if (comparison === 0) {
    return (
      <Badge variant="success">
        <CircleCheck aria-hidden="true" />
        Cuadrada
      </Badge>
    )
  }

  if (comparison < 0) {
    return (
      <Badge variant="warning">
        <AlertTriangle aria-hidden="true" />
        Faltante
      </Badge>
    )
  }

  return (
    <Badge variant="danger">
      <AlertCircle aria-hidden="true" />
      Sobrante
    </Badge>
  )
}
