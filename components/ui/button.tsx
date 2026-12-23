import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * Métricas de `DESIGN.md`, sección 6: radio `--radius-md`, sin sombra, gap
 * icono–texto de 8 px y anillo de foco de 2 px con 2 px de separación.
 * `default` y `outline` se conservan como alias de `primary` y `secondary`.
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent bg-clip-padding whitespace-nowrap transition-colors duration-[120ms] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-hover",
        secondary:
          "border-border-control bg-surface text-foreground hover:bg-surface-muted active:bg-surface-muted",
        ghost:
          "bg-transparent text-text-secondary hover:bg-surface-muted hover:text-foreground active:bg-surface-muted",
        destructive: "bg-danger text-primary-foreground hover:bg-danger-hover",
        success: "bg-success text-primary-foreground hover:bg-success-hover",
        // Alias de compatibilidad con la nomenclatura de shadcn/ui.
        default:
          "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-hover",
        outline:
          "border-border-control bg-surface text-foreground hover:bg-surface-muted active:bg-surface-muted",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-8 px-3 text-sm [&_svg:not([class*='size-'])]:size-4",
        md: "h-10 px-4 text-sm [&_svg:not([class*='size-'])]:size-5",
        lg: "h-12 px-5 text-base [&_svg:not([class*='size-'])]:size-5",
        xl: "h-14 px-6 text-lg [&_svg:not([class*='size-'])]:size-6",
        icon: "size-11 [&_svg:not([class*='size-'])]:size-5",
        // Alias de compatibilidad con la nomenclatura de shadcn/ui.
        default: "h-12 px-5 text-base [&_svg:not([class*='size-'])]:size-5",
        xs: "h-8 px-3 text-sm [&_svg:not([class*='size-'])]:size-4",
        "icon-sm": "size-10 [&_svg:not([class*='size-'])]:size-5",
        "icon-lg": "size-12 [&_svg:not([class*='size-'])]:size-6",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "lg",
    },
  }
)

function Button({
  className,
  variant = "primary",
  size = "lg",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
