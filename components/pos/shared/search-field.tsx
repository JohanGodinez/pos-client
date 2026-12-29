"use client"

import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

/**
 * Buscador de `DESIGN.md`, sección 7: campo de 48 px con icono `Search` de
 * 20 px a la izquierda y botón limpiar (`X`) de 44×44 px a la derecha.
 */
export function SearchField({
  id,
  label,
  value,
  onChange,
  placeholder = "Buscar",
}: {
  id: string
  /** Texto del label visible solo para lectores de pantalla. */
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
        aria-hidden="true"
      />
      <Input
        id={id}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="px-11"
      />
      {value !== "" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-1/2 right-0 -translate-y-1/2"
          aria-label="Limpiar búsqueda"
          onClick={() => onChange("")}
        >
          <X className="size-5" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  )
}
