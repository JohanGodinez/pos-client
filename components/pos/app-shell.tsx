import type { ReactNode } from "react";
import { Clock, Store, User, Wifi, WifiOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { businessConfig } from "@/lib/config";
import { cashSession, navItems, recentSales } from "@/lib/mock";
import { getNavIcon } from "./nav-icons";

/** Rol provisional: hasta que exista sesión real solo se conoce el cajero. */
const USER_ROLE = "Cajero";

const pendingSales = recentSales.filter(
  (sale) => sale.status === "pending_sync",
).length;

/**
 * Barra superior de 56 px y rail de navegación de 72 px (`DESIGN.md`, sección 7).
 *
 * Los destinos se pintan con `<a>` planos porque las rutas de `navItems` aún no
 * existen; cuando se creen, se sustituyen por `next/link`.
 */
export function AppShell({
  children,
  activeId,
}: {
  children: ReactNode;
  /** `id` del destino activo en `navItems`; sin valor, ninguno se marca. */
  activeId?: string;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-surface px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Store className="size-5 shrink-0 text-text-muted" aria-hidden="true" />
          <span className="truncate text-base leading-6 font-semibold text-foreground">
            {businessConfig.name}
          </span>
          <span className="text-text-muted" aria-hidden="true">
            ·
          </span>
          <span className="truncate text-sm leading-5 text-text-secondary">
            {cashSession.register}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-4">
          {pendingSales > 0 ? (
            <Badge variant="warning">
              <WifiOff aria-hidden="true" />
              Sin conexión · {pendingSales} ventas pendientes
            </Badge>
          ) : (
            <Badge variant="neutral">
              <Wifi aria-hidden="true" />
              Sincronizado
            </Badge>
          )}

          {cashSession.status === "open" ? (
            <Badge variant="success">
              <Clock aria-hidden="true" />
              Turno abierto
            </Badge>
          ) : (
            <Badge variant="neutral">
              <Clock aria-hidden="true" />
              Turno cerrado
            </Badge>
          )}

          <div className="flex items-center gap-2">
            <User className="size-5 shrink-0 text-text-muted" aria-hidden="true" />
            <span className="text-sm leading-5 text-foreground">
              {cashSession.cashier}
            </span>
            <span className="text-sm leading-5 text-text-secondary">
              {USER_ROLE}
            </span>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <nav
          aria-label="Navegación principal"
          className="flex w-18 shrink-0 flex-col gap-2 border-r border-border bg-surface p-2"
        >
          {navItems.map((item) => {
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

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
