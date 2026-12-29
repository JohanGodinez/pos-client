"use client"

import { AppShell } from "@/components/pos/layout/app-shell"
import { SalesHistory } from "@/components/pos/sales/sales-history"

export default function VentasPage() {
  return (
    <AppShell activeId="ventas">
      <SalesHistory />
    </AppShell>
  )
}
