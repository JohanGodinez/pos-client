"use client"

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Trash2,
  WifiOff,
} from "lucide-react"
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
import { shortId } from "@/lib/api/inventory"
import { formatDateTime, formatMoney } from "@/lib/format"
import { EmptyState } from "@/components/pos/shared/empty-state"
import { useOffline } from "./offline-provider"

/** Diálogo de cola de sincronización offline (ventas pendientes y rechazadas). */
export function OfflineSyncDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const {
    isOnline,
    pendingSales,
    pendingCount,
    isSyncing,
    syncNow,
    retrySale,
    discardSale,
  } = useOffline()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span>Sincronización sin conexión</span>
            {isOnline ? (
              <Badge variant="success">En línea</Badge>
            ) : (
              <Badge variant="warning">
                <WifiOff aria-hidden="true" />
                Sin conexión
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            Las ventas cobradas sin conexión se guardan en este equipo y se
            envían automáticamente al recuperar la conexión usando su UUID
            idempotente.
          </DialogDescription>
        </DialogHeader>

        {pendingSales.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="Cola de sincronización vacía"
            description="Todas las ventas registradas en este equipo están sincronizadas con el servidor."
          />
        ) : (
          <ul className="flex max-h-80 flex-col gap-3 overflow-y-auto">
            {pendingSales.map((item) => (
              <li
                key={item.clientUuid}
                className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-foreground">
                      {shortId(item.clientUuid)}
                    </span>
                    {item.status === "rejected" ? (
                      <Badge variant="danger">
                        <AlertCircle aria-hidden="true" />
                        Rechazada
                      </Badge>
                    ) : item.status === "syncing" ? (
                      <Badge variant="neutral">
                        <Loader2
                          className="animate-spin"
                          aria-hidden="true"
                        />
                        Sincronizando
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        <AlertTriangle aria-hidden="true" />
                        Pendiente
                      </Badge>
                    )}
                  </div>
                  <span className="amount text-sm font-bold text-foreground">
                    {formatMoney(item.total)}
                  </span>
                </div>

                <p className="text-xs leading-4 text-text-secondary tabular-nums">
                  {item.warehouseName} · {item.lineCount}{" "}
                  {item.lineCount === 1 ? "línea" : "líneas"} ·{" "}
                  {formatDateTime(item.queuedAt)}
                </p>

                {item.errorMessage ? (
                  <p
                    role="alert"
                    className="rounded-md border border-danger-border bg-danger-tint px-2.5 py-1.5 text-xs text-danger"
                  >
                    {item.errorMessage}
                  </p>
                ) : null}

                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    disabled={!isOnline || isSyncing}
                    onClick={() => {
                      void retrySale(item.clientUuid)
                    }}
                  >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    Reintentar
                  </Button>
                  {item.status === "rejected" ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="lg"
                      disabled={isSyncing}
                      onClick={() => {
                        void discardSale(item.clientUuid)
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Descartar
                    </Button>
                  ) : null}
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
          {pendingCount > 0 ? (
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={!isOnline || isSyncing}
              onClick={() => {
                void syncNow()
              }}
            >
              {isSyncing ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-5" aria-hidden="true" />
              )}
              Sincronizar ahora ({pendingCount})
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
