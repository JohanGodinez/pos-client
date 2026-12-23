"use client"

import * as React from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Select nativo estilizado con las métricas de `DESIGN.md`, sección 6: 48 px
 * de alto por defecto (40 px con `className="h-10"`), padding horizontal de
 * 12 px, borde `--border-control`, radio `--radius-md` y estado de error con
 * borde `--danger` y fondo `--danger-tint` a través de `aria-invalid`.
 *
 * Se usa el elemento nativo porque el catálogo no necesita búsqueda dentro
 * del desplegable; si una lista supera las 5 opciones, hay que sustituirlo
 * por un combobox con búsqueda (regla de `DESIGN.md`).
 */
function Select({
  className,
  children,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        data-slot="select"
        className={cn(
          "h-12 w-full appearance-none rounded-md border border-border-control bg-surface px-3 pr-8 text-base text-foreground transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-muted disabled:text-text-disabled aria-invalid:border-danger aria-invalid:bg-danger-tint",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-text-muted"
        aria-hidden="true"
      />
    </div>
  )
}

export { Select }
