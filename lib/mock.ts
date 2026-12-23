/**
 * Datos de ejemplo temporales para pintar la interfaz mientras no exista la
 * API. Se sustituirán por llamadas reales a `pos-api` cuando esté disponible
 * (ver `PLAN.md`); `navItems` contiene las rutas activas del app shell.
 */
import { formatMoney, formatQuantity } from "./format";

export type DashboardKpi = {
  id: string;
  label: string;
  value: string;
  hint?: string;
  trend?: "up" | "down" | "flat";
};

export const kpis: DashboardKpi[] = [
  {
    id: "sales-today",
    label: "Ventas de hoy",
    value: formatMoney("1284.50"),
    hint: `Ayer: ${formatMoney("1120.40")}`,
    trend: "up",
  },
  {
    id: "tickets",
    label: "Tickets emitidos",
    value: formatQuantity(38),
    hint: "3 pendientes de sincronizar",
    trend: "up",
  },
  {
    id: "average-ticket",
    label: "Ticket medio",
    value: formatMoney("33.80"),
    hint: `Objetivo: ${formatMoney("30.00")}`,
    trend: "up",
  },
  {
    id: "cash-balance",
    label: "Saldo de caja",
    value: formatMoney("412.75"),
    hint: `Fondo inicial: ${formatMoney("200.00")}`,
    trend: "flat",
  },
];

export type CashSession = {
  id: string;
  register: string;
  cashier: string;
  openedAt: string;
  openingAmount: string;
  status: "open" | "closed";
};

export const cashSession: CashSession = {
  id: "cs-2026-12-21-01",
  register: "Caja 01",
  cashier: "Lucía Fernández",
  openedAt: "2026-12-21T08:00:00+01:00",
  openingAmount: "200.00",
  status: "open",
};

export type StockAlert = {
  id: string;
  sku: string;
  name: string;
  stock: number;
  minimum: number;
  warehouse: string;
};

export const stockAlerts: StockAlert[] = [
  {
    id: "sa-1",
    sku: "ALM-0012",
    name: "Arroz redondo 1 kg",
    stock: 6,
    minimum: 24,
    warehouse: "Almacén central",
  },
  {
    id: "sa-2",
    sku: "LAC-0045",
    name: "Leche entera 1 L",
    stock: 4,
    minimum: 30,
    warehouse: "Tienda",
  },
  {
    id: "sa-3",
    sku: "BEB-0108",
    name: "Café molido 250 g",
    stock: 3,
    minimum: 12,
    warehouse: "Tienda",
  },
  {
    id: "sa-4",
    sku: "LIM-0217",
    name: "Detergente lavadora 3 L",
    stock: 2,
    minimum: 10,
    warehouse: "Almacén central",
  },
];

export type RecentSale = {
  id: string;
  folio: string;
  time: string;
  cashier: string;
  items: number;
  total: string;
  paymentMethod: "cash" | "card" | "transfer" | "mixed";
  status: "completed" | "pending_sync" | "refunded";
};

export const recentSales: RecentSale[] = [
  {
    id: "sale-0184",
    folio: "T-000184",
    time: "2026-12-21T13:42:00+01:00",
    cashier: "Lucía Fernández",
    items: 7,
    total: "64.30",
    paymentMethod: "card",
    status: "completed",
  },
  {
    id: "sale-0183",
    folio: "T-000183",
    time: "2026-12-21T13:15:00+01:00",
    cashier: "Lucía Fernández",
    items: 2,
    total: "18.75",
    paymentMethod: "cash",
    status: "pending_sync",
  },
  {
    id: "sale-0182",
    folio: "T-000182",
    time: "2026-12-21T12:51:00+01:00",
    cashier: "Marc Ortega",
    items: 12,
    total: "212.00",
    paymentMethod: "mixed",
    status: "completed",
  },
  {
    id: "sale-0181",
    folio: "T-000181",
    time: "2026-12-21T12:07:00+01:00",
    cashier: "Marc Ortega",
    items: 1,
    total: "9.99",
    paymentMethod: "cash",
    status: "refunded",
  },
  {
    id: "sale-0180",
    folio: "T-000180",
    time: "2026-12-21T11:34:00+01:00",
    cashier: "Lucía Fernández",
    items: 5,
    total: "45.90",
    paymentMethod: "transfer",
    status: "completed",
  },
  {
    id: "sale-0179",
    folio: "T-000179",
    time: "2026-12-21T10:58:00+01:00",
    cashier: "Marc Ortega",
    items: 9,
    total: "128.40",
    paymentMethod: "card",
    status: "completed",
  },
];

export type NavItem = {
  id: string;
  label: string;
  href: string;
  /** Nombre de un icono de lucide-react en PascalCase. */
  icon: string;
};

/** Rutas activas del app shell; login es una pantalla de autenticación. */
export const navItems: NavItem[] = [
  { id: "panel", label: "Panel", href: "/", icon: "LayoutDashboard" },
  { id: "catalogo", label: "Catálogo", href: "/catalogo", icon: "Package" },
];
