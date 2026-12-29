"use client"

import { AppShell } from "@/components/pos/layout/app-shell"
import { PosWorkspace } from "@/components/pos/register/pos-workspace"

export default function CajaPage() {
  return (
    <AppShell activeId="caja" mainClassName="flex-1 p-4">
      <PosWorkspace />
    </AppShell>
  )
}
