"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Clock,
  Loader2,
  LogOut,
  Store,
  User,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useAuth } from "@/components/pos/layout/auth-provider";
import { ErrorState } from "@/components/pos/shared/error-state";
import { useOffline } from "@/components/pos/layout/offline-provider";
import { OfflineSyncDialog } from "@/components/pos/layout/offline-sync-dialog";
import { useBusinessSettings } from "@/components/pos/layout/settings-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatUserRoles } from "@/lib/api/auth";
import { listCashSessions, type CashSessionSummary } from "@/lib/api/cash";
import { isNavItemVisible, navItems } from "@/lib/navigation";
import { getNavIcon } from "./nav-icons";

/**
 * Barra superior de 56 px y rail de navegación de 72 px (`DESIGN.md`, sección 7).
 *
 * Protege las rutas privadas redirigiendo a `/login` cuando no hay una sesión
 * autenticada válida. Los destinos se pintan con `<a>` planos porque el resto
 * de rutas de `navItems` aún no existen.
 */
export function AppShell({
  children,
  activeId,
  mainClassName = "flex-1 p-6",
}: {
  children: ReactNode;
  /** `id` del destino activo en `navItems`; sin valor, ninguno se marca. */
  activeId?: string;
  /** Clases opcionales para el contenedor principal (`DESIGN.md`: 16 px en caja). */
  mainClassName?: string;
}) {
  const router = useRouter();
  const { status, user, error, logout, retrySession } = useAuth();
  const { settings } = useBusinessSettings();
  const { isOnline, pendingCount, rejectedCount, isSyncing } = useOffline();
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const [openSession, setOpenSession] = useState<
    CashSessionSummary | null | undefined
  >(undefined);

  const canReadCash =
    status === "authenticated" &&
    user !== null &&
    user.permissions.includes("cash:read");

  useEffect(() => {
    if (!canReadCash) {
      return;
    }
    const controller = new AbortController();
    let active = true;
    listCashSessions({ status: "open", limit: 1 }, controller.signal)
      .then((sessions) => {
        if (active) {
          setOpenSession(sessions[0] ?? null);
        }
      })
      .catch(() => {
        // Sin conexión o error temporal: no bloquear el shell.
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [canReadCash]);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "error") {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center bg-background p-4">
        <Card className="w-full max-w-[480px] gap-4 p-6">
          <ErrorState
            message={error ?? "No se pudo verificar la sesión."}
            onRetry={retrySession}
          />
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="w-full"
            onClick={logout}
          >
            <LogOut className="size-5" aria-hidden="true" />
            Cerrar sesión
          </Button>
        </Card>
      </div>
    );
  }

  if (status !== "authenticated" || user === null) {
    return (
      <div
        role="status"
        className="flex min-h-full flex-1 flex-col items-center justify-center gap-3 bg-background p-6 text-text-secondary"
      >
        <Loader2
          className="size-8 animate-spin text-primary"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <p className="text-sm leading-5">
          {status === "unauthenticated"
            ? "Redirigiendo al inicio de sesión..."
            : "Verificando sesión..."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-1 flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-surface px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Store className="size-5 shrink-0 text-text-muted" aria-hidden="true" />
          <span className="truncate text-base leading-6 font-semibold text-foreground">
            {settings.businessName}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-4">
          <button
            type="button"
            onClick={() => setSyncDialogOpen(true)}
            aria-label="Abrir estado de sincronización sin conexión"
            className="inline-flex min-h-11 items-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {rejectedCount > 0 ? (
              <Badge variant="danger" className="shrink-0">
                <AlertCircle aria-hidden="true" />
                {rejectedCount}{" "}
                {rejectedCount === 1 ? "venta rechazada" : "ventas rechazadas"}{" "}
                · Revisar
              </Badge>
            ) : !isOnline ? (
              <Badge variant="warning" className="shrink-0">
                <WifiOff aria-hidden="true" />
                Sin conexión · {pendingCount}{" "}
                {pendingCount === 1 ? "venta pendiente" : "ventas pendientes"}
              </Badge>
            ) : pendingCount > 0 ? (
              <Badge variant="warning" className="shrink-0">
                {isSyncing ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <Wifi aria-hidden="true" />
                )}
                {pendingCount}{" "}
                {pendingCount === 1
                  ? "pendiente de sincronizar"
                  : "pendientes de sincronizar"}
              </Badge>
            ) : (
              <Badge variant="neutral" className="shrink-0">
                <Wifi aria-hidden="true" />
                Sincronizado
              </Badge>
            )}
          </button>

          {canReadCash && openSession !== undefined ? (
            <a
              href="/caja"
              className="inline-flex min-h-11 items-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              aria-label={
                openSession !== null
                  ? "Turno de caja abierto, ir a caja"
                  : "Sin turno abierto, ir a caja"
              }
            >
              {openSession !== null ? (
                <Badge variant="success" className="shrink-0">
                  <Clock aria-hidden="true" />
                  Turno abierto
                </Badge>
              ) : (
                <Badge variant="neutral" className="shrink-0">
                  <Clock aria-hidden="true" />
                  Sin turno abierto
                </Badge>
              )}
            </a>
          ) : null}

          <div className="flex min-w-0 items-center gap-2">
            <User className="size-5 shrink-0 text-text-muted" aria-hidden="true" />
            <span className="max-w-52 truncate text-sm leading-5 text-foreground">
              {user.email}
            </span>
            <span className="whitespace-nowrap text-sm leading-5 text-text-secondary">
              {formatUserRoles(user.roles)}
            </span>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="lg"
            onClick={logout}
            aria-label="Cerrar sesión"
          >
            <LogOut className="size-5" aria-hidden="true" />
            Cerrar sesión
          </Button>
        </div>
      </header>

      <div className="flex flex-1">
        <nav
          aria-label="Navegación principal"
          className="flex w-18 shrink-0 flex-col gap-2 border-r border-border bg-surface p-2"
        >
          {navItems
            .filter((item) => isNavItemVisible(item, user.permissions))
            .map((item) => {
            const Icon = getNavIcon(item.icon);
            const isActive = item.id === activeId;

            return (
              <a
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={
                  isActive
                    ? "flex min-h-16 flex-col items-center justify-center gap-1 rounded-md border-l-[3px] border-primary bg-primary-tint px-2 text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    : "flex min-h-16 flex-col items-center justify-center gap-1 rounded-md border-l-[3px] border-transparent px-2 text-text-secondary transition-colors duration-[120ms] hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                }
              >
                {Icon ? (
                  <Icon className="size-6" aria-hidden="true" />
                ) : null}
                <span className="text-xs leading-4 font-medium">{item.label}</span>
              </a>
            );
          })}
        </nav>

        <main className={mainClassName}>{children}</main>
      </div>
      <OfflineSyncDialog
        open={syncDialogOpen}
        onOpenChange={setSyncDialogOpen}
      />
    </div>
  );
}
