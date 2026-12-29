"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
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
import { getErrorMessage } from "@/lib/api/client"
import { FieldError } from "./field-error"

/**
 * Confirmación de borrado de `DESIGN.md`, sección 6: el botón destructivo
 * lleva el verbo explícito ("Eliminar producto"), nunca "Aceptar", y no se
 * activa con Enter.
 *
 * Si el servidor rechaza el borrado (por ejemplo, 409 por tener productos), el
 * mensaje se muestra dentro del diálogo y el diálogo permanece abierto.
 */
export function ConfirmDeleteDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onOpenChange,
}: {
  title: string
  description: string
  /** Verbo explícito del botón destructivo. */
  confirmLabel: string
  onConfirm: () => Promise<void>
  onOpenChange: (open: boolean) => void
}) {
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleConfirm() {
    setIsDeleting(true)
    setError(null)

    try {
      await onConfirm()
      onOpenChange(false)
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {error !== null ? <FieldError>{error}</FieldError> : null}

        <DialogFooter>
          <DialogClose disabled={isDeleting}>Cancelar</DialogClose>
          <Button
            type="button"
            variant="destructive"
            size="lg"
            disabled={isDeleting}
            onClick={() => {
              void handleConfirm()
            }}
          >
            {isDeleting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
