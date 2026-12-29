"use client";

import { Keyboard } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SHORTCUTS: ReadonlyArray<{ keys: string; description: string }> = [
  {
    keys: "/",
    description: "Enfocar el buscador de productos o código de barras",
  },
  {
    keys: "F2",
    description: "Abrir el diálogo de cobro de la venta actual",
  },
  {
    keys: "F4",
    description:
      "Poner la venta actual en espera (o abrir ventas en espera si el carrito está vacío)",
  },
  {
    keys: "Esc",
    description: "Cerrar el diálogo o ventana abierta",
  },
  {
    keys: "?",
    description: "Mostrar u ocultar esta ayuda de atajos de teclado",
  },
];

/** Diálogo de ayuda con atajos de teclado de `/caja` (`DESIGN.md` §9). */
export function PosShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="size-5 text-primary" aria-hidden="true" />
            Atajos de teclado en caja
          </DialogTitle>
          <DialogDescription>
            Usa estos atajos para cobrar más rápido sin soltar el teclado.
          </DialogDescription>
        </DialogHeader>

        <ul className="flex flex-col divide-y divide-border">
          {SHORTCUTS.map((item) => (
            <li
              key={item.keys}
              className="flex items-center justify-between gap-4 py-3 text-sm leading-5"
            >
              <span className="text-foreground">{item.description}</span>
              <kbd className="inline-flex min-w-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface-muted px-2 py-1 font-mono text-xs font-semibold text-foreground">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>

        <DialogFooter>
          <DialogClose>Cerrar</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
