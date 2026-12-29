"use client"

import { AppShell } from "@/components/pos/layout/app-shell"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { PurchasesWorkspace } from "@/components/pos/purchases/purchases-workspace"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"

function ComprasContent() {
  const { hasPermission, hasAnyPermission } = useAuth()

  if (!hasPermission("inventory:read")) {
    return (
      <RestrictedAccess description="No tienes permisos para consultar proveedores ni órdenes de compra." />
    )
  }

  return (
    <PurchasesWorkspace
      canWrite={hasPermission("inventory:create")}
      canReadCatalog={hasAnyPermission(["catalog:read", "sales:create"])}
    />
  )
}

export default function ComprasPage() {
  return (
    <AppShell activeId="compras">
      <ComprasContent />
    </AppShell>
  )
}
