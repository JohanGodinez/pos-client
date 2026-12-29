import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * Estado vacío de `DESIGN.md`, sección 6: icono de 32 px + título de 16 px/600
 * + descripción de 14 px + una acción `secondary`, centrado en el contenedor.
 *
 * `action` es opcional: los usos actuales lo omiten porque las rutas de los
 * módulos aún no existen y no hay ningún destino al que enlazar.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center">
      <Icon className="size-8 text-text-muted" strokeWidth={1.75} aria-hidden="true" />
      <p className="text-base leading-6 font-semibold text-foreground">{title}</p>
      <p className="text-sm leading-5 text-text-secondary">{description}</p>
      {action}
    </div>
  );
}
