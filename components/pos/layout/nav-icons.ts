import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  Package,
  ReceiptText,
  Settings,
  ShoppingCart,
  Truck,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react"

/**
 * Mapa explícito de los iconos que usa `navItems` de `lib/navigation.ts`.
 *
 * Los nombres llegan como cadenas desde los datos, pero los componentes se
 * importan de forma estática: no se resuelve ningún icono dinámicamente.
 * Si `navItems` gana un destino nuevo, hay que añadir su icono aquí.
 */
export const navIcons: Record<string, LucideIcon> = {
  LayoutDashboard,
  ShoppingCart,
  ReceiptText,
  Wallet,
  Package,
  Boxes,
  Truck,
  UserRound,
  Users,
  BarChart3,
  Settings,
};

/** Icono de un destino de navegación, o `null` si el nombre no está en el mapa. */
export function getNavIcon(name: string): LucideIcon | null {
  return navIcons[name] ?? null;
}
