"use client"

import { Delete } from "lucide-react"
import { Button } from "@/components/ui/button"

export type NumericKeypadKey =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "."
  | "backspace"

const KEYS: readonly NumericKeypadKey[] = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  ".",
  "0",
  "backspace",
]

/**
 * Aplica una tecla del teclado numérico a una cadena decimal respetando el
 * máximo de dígitos enteros y decimales permitidos por la API.
 */
export function applyNumericKeypadKey(
  current: string,
  key: NumericKeypadKey,
  maxIntegerDigits = 10,
  maxDecimals = 2,
): string {
  if (key === "backspace") {
    return current.slice(0, -1)
  }

  if (key === ".") {
    if (current.includes(".")) {
      return current
    }
    return current === "" ? "0." : `${current}.`
  }

  const parts = current.split(".")
  if (parts.length === 2) {
    if (parts[1].length >= maxDecimals) {
      return current
    }
    return `${current}${key}`
  }

  if (current === "0") {
    return key
  }
  if (current.length >= maxIntegerDigits) {
    return current
  }
  return `${current}${key}`
}

/**
 * Teclado numérico táctil de `DESIGN.md`, sección 7: rejilla 3×4, gap 8 px,
 * botones `secondary` de 64 px de alto y texto 20 px/600.
 */
export function NumericKeypad({
  onKeyPress,
  disabled = false,
  label = "Teclado numérico",
}: {
  onKeyPress: (key: NumericKeypadKey) => void
  disabled?: boolean
  label?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-3 gap-2"
    >
      {KEYS.map((key) => {
        const isBackspace = key === "backspace"

        return (
          <Button
            key={key}
            type="button"
            variant="secondary"
            disabled={disabled}
            aria-label={isBackspace ? "Borrar dígito" : key === "." ? "Punto decimal" : key}
            onClick={() => onKeyPress(key)}
            className="h-16 text-xl leading-7 font-semibold tabular-nums"
          >
            {isBackspace ? (
              <Delete className="size-5" aria-hidden="true" />
            ) : (
              key
            )}
          </Button>
        )
      })}
    </div>
  )
}
