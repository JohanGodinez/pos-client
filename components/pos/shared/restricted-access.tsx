import Link from "next/link"
import { ShieldAlert } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

/**
 * Estado de pantalla bloqueada cuando la sesión no posee el permiso requerido
 * para consultar el módulo solicitado.
 */
export function RestrictedAccess({
  title = "Acceso restringido",
  description,
}: {
  title?: string
  description: string
}) {
  return (
    <Card className="mx-auto max-w-[640px] p-6">
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <ShieldAlert
          className="size-8 text-danger"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <h1 className="text-xl leading-7 font-semibold text-foreground">
          {title}
        </h1>
        <p className="max-w-[480px] text-sm leading-5 text-text-secondary">
          {description}
        </p>
        <Link
          href="/"
          className={buttonVariants({ variant: "secondary", size: "lg" })}
        >
          Volver al panel
        </Link>
      </div>
    </Card>
  )
}
