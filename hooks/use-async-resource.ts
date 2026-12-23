"use client"

import { useEffect, useState } from "react"
import { getErrorMessage, isAbortError } from "@/lib/api/client"

/** Estado de un recurso cargado desde la API. */
export type AsyncResource<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; message: string }

type StoredResource<T> = { key: string; result: AsyncResource<T> }

/**
 * Carga un recurso de la API y lo vuelve a pedir cada vez que cambia `key`
 * (filtros, página o un contador de recarga), cancelando la petición anterior
 * con `AbortController`.
 *
 * El estado de carga se deriva de la clave pedida frente a la clave cargada:
 * mientras no coincidan, el recurso se considera `loading`, así no hay que
 * sincronizar un booleano con un efecto.
 *
 * `load` debe ser estable (`useCallback`): forma parte de las dependencias.
 */
export function useAsyncResource<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
): AsyncResource<T> {
  const [stored, setStored] = useState<StoredResource<T> | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    void load(controller.signal).then(
      (data) => {
        if (active) {
          setStored({ key, result: { status: "ready", data } })
        }
      },
      (error: unknown) => {
        if (active && !isAbortError(error)) {
          setStored({
            key,
            result: { status: "error", message: getErrorMessage(error) },
          })
        }
      },
    )

    return () => {
      active = false
      controller.abort()
    }
  }, [key, load])

  return stored !== null && stored.key === key
    ? stored.result
    : { status: "loading" }
}
