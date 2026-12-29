"use client"

import { Clock, Play, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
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
import { formatDateTime, formatMoney } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import type { CartLine, DiscountDraft } from "./pos-sale-types"

export interface HeldSaleTicket {
  id: string
  warehouseId: string
  heldAt: string
  label: string
  lines: CartLine[]
  ticketDiscount: DiscountDraft
  totalPreview: string
}

/** Diálogo para retomar o descartar ventas en espera del almacén activo. */
export function PosHeldSalesDialog({
  open,
  onOpenChange,
  heldSales,
  hasActiveCart,
  onResume,
  onDiscard,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  heldSales: readonly HeldSaleTicket[]
  hasActiveCart: boolean
  onResume: (ticket: HeldSaleTicket) => void
  onDiscard: (id: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="size-5 text-text-secondary" aria-hidden="true" />
            Ventas en espera
          </DialogTitle>
          <DialogDescription>
            {hasActiveCart
              ? "Al retomar una venta en espera, el carrito actual pasará automáticamente a espera."
              : "Selecciona una venta en espera para retomarla en caja."}
          </DialogDescription>
        </DialogHeader>

        {heldSales.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="Sin ventas en espera"
            description="Pulsa «Espera» en el ticket para estacionar una venta mientras atiendes a otro cliente."
          />
        ) : (
          <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
            {heldSales.map((ticket) => (
              <li
                key={ticket.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {ticket.label}
                    </span>
                    <Badge variant="neutral">En espera</Badge>
                  </div>
                  <span className="text-xs leading-4 text-text-secondary tabular-nums">
                    {formatDateTime(ticket.heldAt)} · {ticket.lines.length}{" "}
                    {ticket.lines.length === 1 ? "artículo" : "artículos"} ·{" "}
                    <strong className="text-foreground">
                      {formatMoney(ticket.totalPreview)}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => {
                      onResume(ticket)
                      onOpenChange(false)
                    }}
                  >
                    <Play className="size-4" aria-hidden="true" />
                    Retomar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Descartar venta en espera ${ticket.label}`}
                    onClick={() => onDiscard(ticket.id)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <DialogFooter>
          <DialogClose
            render={<Button type="button" variant="secondary" size="lg" />}
          >
            Cerrar
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
