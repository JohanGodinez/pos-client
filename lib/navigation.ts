import type { Permission } from "@/lib/api/auth";

export type NavItem = {
  id: string;
  label: string;
  href: string;
  /** Nombre de un icono de lucide-react en PascalCase. */
  icon: string;
  /** Permisos que habilitan el destino (basta con uno); si se omite, siempre visible. */
  permissions?: readonly Permission[];
};

/** Rutas activas del app shell; login es una pantalla de autenticación. */
export const navItems: NavItem[] = [
  { id: "panel", label: "Panel", href: "/", icon: "LayoutDashboard" },
  {
    id: "caja",
    label: "Caja",
    href: "/caja",
    icon: "ShoppingCart",
    permissions: ["sales:create", "cash:read"],
  },
  {
    id: "ventas",
    label: "Ventas",
    href: "/ventas",
    icon: "ReceiptText",
    permissions: ["sales:read"],
  },
  {
    id: "clientes",
    label: "Clientes",
    href: "/clientes",
    icon: "UserRound",
    permissions: ["sales:create", "sales:read"],
  },
  {
    id: "catalogo",
    label: "Catálogo",
    href: "/catalogo",
    icon: "Package",
    permissions: ["catalog:read"],
  },
  {
    id: "inventario",
    label: "Inventario",
    href: "/inventario",
    icon: "Boxes",
    permissions: ["inventory:read"],
  },
  {
    id: "compras",
    label: "Compras",
    href: "/compras",
    icon: "Truck",
    permissions: ["inventory:read"],
  },
  {
    id: "reportes",
    label: "Reportes",
    href: "/reportes",
    icon: "BarChart3",
    permissions: ["sales:read"],
  },
  {
    id: "usuarios",
    label: "Usuarios",
    href: "/usuarios",
    icon: "Users",
    permissions: ["users:read"],
  },
  {
    id: "configuracion",
    label: "Ajustes",
    href: "/configuracion",
    icon: "Settings",
    permissions: ["users:update"],
  },
];

/** `true` si el destino no exige permisos o el usuario posee al menos uno. */
export function isNavItemVisible(
  item: NavItem,
  permissions: readonly Permission[],
): boolean {
  if (!item.permissions || item.permissions.length === 0) {
    return true;
  }
  return item.permissions.some((permission) =>
    permissions.includes(permission),
  );
}
