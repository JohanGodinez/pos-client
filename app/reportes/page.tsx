"use client"

import { AppShell } from "@/components/pos/layout/app-shell"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { ReportsWorkspace } from "@/components/pos/reports/reports-workspace"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"

function ReportesContent() {
  const { hasPermission } = useAuth()

  if (!hasPermission("sales:read")) {
    return (
      <RestrictedAccess description="No tienes permisos para consultar reportes gerenciales ni la bitácora de auditoría." />
    )
  }

  return <ReportsWorkspace />
}

export default function ReportesPage() {
  return (
    <AppShell activeId="reportes">
      <ReportesContent />
    </AppShell>
  )
}
