"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import type { SwitchRootProps } from "@base-ui/react/switch"
import { cn } from "@/lib/utils"

/**
 * Switch de `DESIGN.md`, sección 6: control de 20 px de alto dentro de un área
 * de toque de 44 px, radio completo, checked en `--primary` con marca blanca y
 * disabled en `--text-disabled`.
 */
function Switch({ className, ...props }: SwitchRootProps) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "group/switch inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none flex h-5 w-9 items-center rounded-full border border-border-control bg-surface-muted transition-colors duration-[120ms] group-data-[checked]/switch:border-primary group-data-[checked]/switch:bg-primary group-data-[disabled]/switch:border-border"
      >
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="size-4 rounded-full bg-text-muted transition-transform duration-[120ms] group-data-[checked]/switch:translate-x-4 group-data-[checked]/switch:bg-primary-foreground group-data-[disabled]/switch:bg-text-disabled"
        />
      </span>
    </SwitchPrimitive.Root>
  )
}

export { Switch }
