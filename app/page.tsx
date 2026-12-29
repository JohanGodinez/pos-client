"use client"

import { AppShell } from "@/components/pos/layout/app-shell"
import { DashboardPanel } from "@/components/pos/dashboard/dashboard-panel"

export default function DashboardPage() {
  return (
    <AppShell activeId="panel">
      <DashboardPanel />
    </AppShell>
  )
}
