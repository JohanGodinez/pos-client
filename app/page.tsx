"use client";

import { Clock, Package, ShoppingCart } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/pos/app-shell";
import { EmptyState } from "@/components/pos/empty-state";
import { getNavIcon } from "@/components/pos/nav-icons";
import { StatusBadge } from "@/components/pos/status-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format";
import {
  cashSession,
  kpis,
  navItems,
  recentSales,
  stockAlerts,
  type RecentSale,
} from "@/lib/mock";

const PAYMENT_METHOD_LABELS: Record<RecentSale["paymentMethod"], string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  mixed: "Mixto",
};

export default function DashboardPage() {
  return (
    <AppShell activeId="panel">
      <div className="flex flex-col gap-6">
        <h1 className="text-xl leading-7 font-semibold text-foreground">
          Panel
        </h1>

        <section aria-label="Indicadores del día">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((kpi) => (
              <Card key={kpi.id} className="gap-1">
                <p className="text-sm leading-5 text-text-secondary">
                  {kpi.label}
                </p>
                <p className="amount text-2xl leading-8 font-bold text-foreground">
                  {kpi.value}
                </p>
                {kpi.hint ? (
                  <p className="text-right text-xs leading-4 text-text-muted">
                    {kpi.hint}
                  </p>
                ) : null}
              </Card>
            ))}
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-labelledby="caja-title">
            <Card>
              <CardHeader>
                <CardTitle id="caja-title">Caja</CardTitle>
                <CardAction>
                  {cashSession.status === "open" ? (
                    <Badge variant="success">
                      <Clock aria-hidden="true" />
                      Abierta
                    </Badge>
                  ) : (
                    <Badge variant="neutral">
                      <Clock aria-hidden="true" />
                      Cerrada
                    </Badge>
                  )}
                </CardAction>
              </CardHeader>
              <CardContent>
                <dl className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-sm leading-5 text-text-secondary">
                      Caja
                    </dt>
                    <dd className="text-sm leading-5 text-foreground">
                      {cashSession.register}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-sm leading-5 text-text-secondary">
                      Cajero
                    </dt>
                    <dd className="text-sm leading-5 text-foreground">
                      {cashSession.cashier}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-sm leading-5 text-text-secondary">
                      Apertura
                    </dt>
                    <dd className="text-sm leading-5 text-foreground">
                      {formatDateTime(cashSession.openedAt)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-sm leading-5 text-text-secondary">
                      Fondo inicial
                    </dt>
                    <dd className="amount text-sm leading-5 font-semibold text-foreground">
                      {formatMoney(cashSession.openingAmount)}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="stock-title">
            <Card>
              <CardHeader>
                <CardTitle id="stock-title">Stock bajo</CardTitle>
              </CardHeader>
              <CardContent>
                {stockAlerts.length === 0 ? (
                  <EmptyState
                    icon={Package}
                    title="Sin alertas de stock"
                    description="Todos los productos están por encima del mínimo."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>SKU</TableHead>
                        <TableHead>Producto</TableHead>
                        <TableHead>Almacén</TableHead>
                        <TableHead className="text-right">Stock</TableHead>
                        <TableHead className="text-right">Mínimo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {stockAlerts.map((alert) => {
                        const isOut = alert.stock === 0;
                        const isLow = !isOut && alert.stock < alert.minimum;

                        return (
                          <TableRow key={alert.id}>
                            <TableCell className="font-mono text-sm">
                              {alert.sku}
                            </TableCell>
                            <TableCell className="text-sm">
                              {alert.name}
                            </TableCell>
                            <TableCell className="text-sm text-text-secondary">
                              {alert.warehouse}
                            </TableCell>
                            <TableCell className="amount">
                              <span
                                className={cn(
                                  "font-semibold",
                                  isOut
                                    ? "text-danger"
                                    : isLow
                                      ? "text-warning"
                                      : "text-foreground",
                                )}
                              >
                                {formatQuantity(alert.stock)}
                              </span>
                              {isOut ? (
                                <span className="sr-only">Sin stock</span>
                              ) : isLow ? (
                                <span className="sr-only">
                                  Por debajo del mínimo
                                </span>
                              ) : null}
                            </TableCell>
                            <TableCell className="amount text-text-secondary">
                              {formatQuantity(alert.minimum)}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </section>
        </div>

        <section aria-labelledby="ventas-title">
          <Card>
            <CardHeader>
              <CardTitle id="ventas-title">Ventas recientes</CardTitle>
            </CardHeader>
            <CardContent>
              {recentSales.length === 0 ? (
                <EmptyState
                  icon={ShoppingCart}
                  title="Sin ventas recientes"
                  description="Las ventas de esta caja aparecerán aquí."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Folio</TableHead>
                      <TableHead>Hora y cajero</TableHead>
                      <TableHead className="text-right">Artículos</TableHead>
                      <TableHead>Método de pago</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentSales.map((sale) => (
                      <TableRow key={sale.id}>
                        <TableCell className="font-mono text-sm">
                          {sale.folio}
                        </TableCell>
                        <TableCell className="text-sm">
                          <span className="tabular-nums">
                            {formatDateTime(sale.time)}
                          </span>
                          <span className="text-text-muted" aria-hidden="true">
                            {" · "}
                          </span>
                          <span className="text-text-secondary">
                            {sale.cashier}
                          </span>
                        </TableCell>
                        <TableCell className="amount">
                          {formatQuantity(sale.items)}
                        </TableCell>
                        <TableCell className="text-sm">
                          {PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                        </TableCell>
                        <TableCell className="amount font-semibold">
                          {formatMoney(sale.total)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={sale.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="accesos-title" className="flex flex-col gap-3">
          <h2
            id="accesos-title"
            className="text-base leading-6 font-semibold text-foreground"
          >
            Accesos rápidos
          </h2>
          <div className="flex flex-wrap gap-2">
            {navItems.map((item) => {
              const Icon = getNavIcon(item.icon);

              return (
                <a
                  key={item.id}
                  href={item.href}
                  className={buttonVariants({ variant: "secondary", size: "lg" })}
                >
                  {Icon ? <Icon className="size-5" aria-hidden="true" /> : null}
                  {item.label}
                </a>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
