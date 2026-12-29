"use client"

import { useState } from "react"
import { AppShell } from "@/components/pos/layout/app-shell"
import { useAuth } from "@/components/pos/layout/auth-provider"
import { RestrictedAccess } from "@/components/pos/shared/restricted-access"
import { RolePermissionsPanel } from "@/components/pos/users/role-permissions-panel"
import { UsersManagement } from "@/components/pos/users/users-management"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"

function UsuariosWorkspace() {
  const { user, hasPermission } = useAuth()
  const [tab, setTab] = useState("usuarios")

  if (user === null || !hasPermission("users:read")) {
    return (
      <RestrictedAccess description="No tienes permisos para ver ni administrar cuentas de usuario ni permisos por rol." />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl leading-7 font-semibold text-foreground">
          Usuarios
        </h1>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="usuarios">Usuarios</TabsTrigger>
          <TabsTrigger value="permisos">Permisos por rol</TabsTrigger>
        </TabsList>

        <TabsContent value="usuarios">
          <UsersManagement embedded />
        </TabsContent>

        <TabsContent value="permisos">
          <RolePermissionsPanel />
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default function UsuariosPage() {
  return (
    <AppShell activeId="usuarios">
      <UsuariosWorkspace />
    </AppShell>
  )
}
