"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * Textarea con las métricas de `DESIGN.md`, sección 6: borde
 * `--border-control`, radio `--radius-md`, padding horizontal de 12 px y
 * estado de error con borde `--danger` y fondo `--danger-tint` a través de
 * `aria-invalid`.
 */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "min-h-24 w-full rounded-md border border-border-control bg-surface px-3 py-2 text-base leading-6 text-foreground transition-colors duration-[120ms] placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-muted disabled:text-text-disabled aria-invalid:border-danger aria-invalid:bg-danger-tint",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
