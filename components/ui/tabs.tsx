"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import type {
  TabsListProps,
  TabsPanelProps,
  TabsRootProps,
  TabsTabProps,
} from "@base-ui/react/tabs"
import { cn } from "@/lib/utils"

/**
 * Pestañas de `DESIGN.md`, sección 6: 44 px de alto, padding horizontal de
 * 16 px, activa con texto `--primary` y borde inferior de 2 px `--primary`,
 * inactiva en `--text-secondary`. El contenido cambia sin animación y el
 * panel inactivo no se monta (`keepMounted` por defecto en `false`).
 */
function Tabs({
  className,
  ...props
}: Omit<TabsRootProps, "value" | "defaultValue" | "onValueChange"> & {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
}) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-4", className)}
      {...props}
    />
  )
}

function TabsList({ className, ...props }: TabsListProps) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn("flex items-center gap-2 border-b border-border", className)}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  value,
  ...props
}: Omit<TabsTabProps, "value"> & { value: string }) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      value={value}
      className={cn(
        "inline-flex h-11 items-center border-b-2 border-transparent px-4 text-sm leading-5 font-semibold text-text-secondary transition-colors duration-[120ms] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[active]:border-primary data-[active]:text-primary",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  value,
  ...props
}: Omit<TabsPanelProps, "value"> & { value: string }) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      value={value}
      className={cn("flex flex-col gap-4", className)}
      {...props}
    />
  )
}

export { Tabs, TabsContent, TabsList, TabsTrigger }
