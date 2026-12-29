import { AlertCircle } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Mensaje de error de formulario de `DESIGN.md`, sección 6: 12 px en
 * `--danger` con icono `AlertCircle` de 16 px, anunciado con `role="alert"`.
 */
export function FieldError({
  id,
  children,
  className,
}: {
  /** `id` del mensaje, para enlazarlo con `aria-describedby` desde el campo. */
  id?: string
  children: string
  className?: string
}) {
  return (
    <p
      id={id}
      role="alert"
      className={cn(
        "flex items-start gap-2 text-xs leading-4 text-danger",
        className
      )}
    >
      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  )
}
