import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * Chip de estado de `DESIGN.md`, sección 6: 24 px de alto, 8 px de padding
 * horizontal, radio completo, texto de 12 px/600, icono opcional de 16 px y
 * trío texto/fondo tenue/borde de la tabla semántica. `default`, `secondary`
 * y `destructive` se conservan como alias de la nomenclatura de shadcn/ui.
 */
const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border px-2 text-xs leading-4 font-semibold whitespace-nowrap transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&>svg]:pointer-events-none [&>svg]:shrink-0 [&>svg]:size-4",
  {
    variants: {
      variant: {
        neutral: "border-border bg-surface-muted text-text-secondary",
        success: "border-success-border bg-success-tint text-success",
        warning: "border-warning-border bg-warning-tint text-warning",
        danger: "border-danger-border bg-danger-tint text-danger",
        // Alias de compatibilidad con la nomenclatura de shadcn/ui.
        default: "border-border bg-surface-muted text-text-secondary",
        secondary: "border-border bg-surface-muted text-text-secondary",
        destructive: "border-danger-border bg-danger-tint text-danger",
        outline: "border-border bg-surface text-foreground",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
)

function Badge({
  className,
  variant = "neutral",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
