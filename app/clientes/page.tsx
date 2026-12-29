"use client"

import { AppShell } from "@/components/pos/layout/app-shell"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { CustomersManagement } from "@/components/pos/customers/customers-management"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"

function CustomersWorkspace() {
  const { hasAnyPermission, hasPermission } = useAuth()

  if (!hasAnyPermission(["sales:create", "sales:read"])) {
    return (
      <RestrictedAccess description="No tienes permisos para consultar el directorio de clientes." />
    )
  }

  return <CustomersManagement canWrite={hasPermission("sales:create")} />
}

export default function ClientesPage() {
  return (
    <AppShell activeId="clientes">
      <CustomersWorkspace />
    </AppShell>
  )
}
