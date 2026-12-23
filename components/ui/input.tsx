import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

/**
 * Métricas de `DESIGN.md`, sección 6: 48 px de alto por defecto (40 px con
 * `className="h-10"`), padding horizontal de 12 px, borde `--border-control`,
 * radio `--radius-md` y estado de error con borde `--danger` y fondo
 * `--danger-tint` a través de `aria-invalid`.
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-md border border-border-control bg-surface px-3 text-base text-foreground transition-colors duration-[120ms] placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring read-only:border-border read-only:bg-surface-muted read-only:text-text-secondary disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-muted disabled:text-text-disabled aria-invalid:border-danger aria-invalid:bg-danger-tint",
        className
      )}
      {...props}
    />
  )
}

export { Input }
