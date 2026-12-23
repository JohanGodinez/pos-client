"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type {
  DialogCloseProps,
  DialogDescriptionProps,
  DialogPopupProps,
  DialogRootProps,
  DialogTitleProps,
} from "@base-ui/react/dialog"
import { cva, type VariantProps } from "class-variance-authority"
import { X } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Diálogo de `DESIGN.md`, sección 6: anchos de 480 / 640 / 800 px, radio
 * `--radius-xl`, padding de 24 px, sombra `--shadow-lg`, fondo de página con
 * el color de texto al 45 %, botón cerrar de 44 px con icono `X` de 20 px y
 * pie con las acciones a la derecha (la principal, a la derecha del todo).
 *
 * No cierra al pulsar fuera cuando la raíz recibe `disablePointerDismissal`
 * (formularios con datos sin guardar).
 */
const dialogContentVariants = cva(
  "relative flex max-h-[calc(100vh-32px)] w-full flex-col gap-4 overflow-y-auto rounded-xl border border-border bg-surface p-6 text-foreground shadow-lg transition-opacity duration-[180ms] ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0",
  {
    variants: {
      size: {
        sm: "max-w-[480px]",
        md: "max-w-[640px]",
        lg: "max-w-[800px]",
      },
    },
    defaultVariants: {
      size: "md",
    },
  }
)

function Dialog(props: DialogRootProps) {
  return <DialogPrimitive.Root {...props} />
}

function DialogContent({
  className,
  children,
  size = "md",
  ...props
}: DialogPopupProps & VariantProps<typeof dialogContentVariants>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop
        data-slot="dialog-backdrop"
        className="fixed inset-0 z-50 bg-foreground/45 transition-opacity duration-[180ms] ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0"
      />
      <DialogPrimitive.Viewport
        data-slot="dialog-viewport"
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
      >
        <DialogPrimitive.Popup
          data-slot="dialog-content"
          className={cn(dialogContentVariants({ size }), className)}
          {...props}
        >
          {children}
          <DialogPrimitive.Close
            data-slot="dialog-close-icon"
            aria-label="Cerrar"
            className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-md text-text-secondary transition-colors duration-[120ms] hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="size-5" aria-hidden="true" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Viewport>
    </DialogPrimitive.Portal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 pr-8", className)}
      {...props}
    />
  )
}

function DialogTitle({ className, ...props }: DialogTitleProps) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-xl leading-7 font-semibold text-foreground", className)}
      {...props}
    />
  )
}

function DialogDescription({ className, ...props }: DialogDescriptionProps) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm leading-5 text-text-secondary", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    />
  )
}

/** Botón que cierra el diálogo; por defecto es `secondary` de 48 px. */
function DialogClose({ className, children, ...props }: DialogCloseProps) {
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      className={cn(buttonVariants({ variant: "secondary", size: "lg" }), className)}
      {...props}
    >
      {children ?? "Cerrar"}
    </DialogPrimitive.Close>
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
}
