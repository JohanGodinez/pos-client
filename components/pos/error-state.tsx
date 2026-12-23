"use client"

import { AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

/**
 * Estado de error de `DESIGN.md`, sección 6: icono `AlertCircle` de 32 px en
 * `--danger` + mensaje + botón "Reintentar".
 */
export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center">
      <AlertCircle
        className="size-8 text-danger"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <p role="alert" className="text-sm leading-5 text-text-secondary">
        {message}
      </p>
      <Button variant="secondary" size="lg" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  )
}
