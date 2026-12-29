"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { ApiError, getErrorMessage } from "@/lib/api/client"
import { createSale, type CreateSaleInput } from "@/lib/api/sales"
import {
  deletePendingSale,
  listPendingSales,
  putPendingSale,
  type OfflinePendingSale,
} from "@/lib/offline/db"

export interface EnqueueOfflineSaleInput {
  payload: CreateSaleInput
  total: string
  lineCount: number
  warehouseName: string
}

interface OfflineContextValue {
  isOnline: boolean
  pendingSales: readonly OfflinePendingSale[]
  pendingCount: number
  rejectedCount: number
  isSyncing: boolean
  enqueueOfflineSale: (
    input: EnqueueOfflineSaleInput,
  ) => Promise<OfflinePendingSale>
  syncNow: () => Promise<void>
  retrySale: (clientUuid: string) => Promise<void>
  discardSale: (clientUuid: string) => Promise<void>
}

const OfflineContext = createContext<OfflineContextValue | null>(null)

function isNetworkFailure(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.statusCode === 0 || error.statusCode >= 500
  }
  return error instanceof TypeError
}

function subscribeOnlineStatus(callback: () => void): () => void {
  window.addEventListener("online", callback)
  window.addEventListener("offline", callback)
  return () => {
    window.removeEventListener("online", callback)
    window.removeEventListener("offline", callback)
  }
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine
}

function getOnlineServerSnapshot(): boolean {
  return true
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getOnlineServerSnapshot,
  )
  const [pendingSales, setPendingSales] = useState<OfflinePendingSale[]>([])
  const [isSyncing, setIsSyncing] = useState(false)
  const syncingRef = useRef(false)

  const syncItems = useCallback(
    async (targetUuid?: string) => {
      if (syncingRef.current) return
      if (typeof navigator !== "undefined" && !navigator.onLine) return

      syncingRef.current = true
      setIsSyncing(true)
      try {
        const items = await listPendingSales()
        const toProcess = targetUuid
          ? items.filter((item) => item.clientUuid === targetUuid)
          : items.filter((item) => item.status === "pending")

        for (const item of toProcess) {
          const syncingItem: OfflinePendingSale = {
            ...item,
            status: "syncing",
            attempts: item.attempts + 1,
          }
          await putPendingSale(syncingItem)
          setPendingSales((current) =>
            current.map((entry) =>
              entry.clientUuid === item.clientUuid ? syncingItem : entry,
            ),
          )

          try {
            await createSale({ ...item.payload, offlineSynced: true })
            await deletePendingSale(item.clientUuid)
            setPendingSales((current) =>
              current.filter((entry) => entry.clientUuid !== item.clientUuid),
            )
          } catch (error) {
            if (isNetworkFailure(error)) {
              const reverted: OfflinePendingSale = {
                ...syncingItem,
                status: "pending",
                errorMessage: "Sin conexión con el servidor",
              }
              await putPendingSale(reverted)
              setPendingSales((current) =>
                current.map((entry) =>
                  entry.clientUuid === item.clientUuid ? reverted : entry,
                ),
              )
              break
            }

            // Rechazo definitivo del servidor (4xx): nunca se descarta en silencio.
            const rejected: OfflinePendingSale = {
              ...syncingItem,
              status: "rejected",
              errorMessage: getErrorMessage(error),
            }
            await putPendingSale(rejected)
            setPendingSales((current) =>
              current.map((entry) =>
                entry.clientUuid === item.clientUuid ? rejected : entry,
              ),
            )
          }
        }
      } finally {
        syncingRef.current = false
        setIsSyncing(false)
      }
    },
    [],
  )

  useEffect(() => {
    let cancelled = false
    listPendingSales()
      .then((items) => {
        if (!cancelled) {
          setPendingSales(items)
        }
      })
      .catch(() => {})

    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {})
    }

    function handleOnline() {
      void syncItems()
    }

    window.addEventListener("online", handleOnline)
    return () => {
      cancelled = true
      window.removeEventListener("online", handleOnline)
    }
  }, [syncItems])

  const enqueueOfflineSale = useCallback(
    async (input: EnqueueOfflineSaleInput): Promise<OfflinePendingSale> => {
      const record: OfflinePendingSale = {
        clientUuid: input.payload.clientUuid,
        payload: { ...input.payload, offlineSynced: true },
        total: input.total,
        lineCount: input.lineCount,
        warehouseName: input.warehouseName,
        queuedAt: new Date().toISOString(),
        status: "pending",
        errorMessage: null,
        attempts: 0,
      }
      await putPendingSale(record)
      setPendingSales((current) => [
        ...current.filter((item) => item.clientUuid !== record.clientUuid),
        record,
      ])
      return record
    },
    [],
  )

  const syncNow = useCallback(() => syncItems(), [syncItems])
  const retrySale = useCallback(
    (clientUuid: string) => syncItems(clientUuid),
    [syncItems],
  )
  const discardSale = useCallback(async (clientUuid: string) => {
    await deletePendingSale(clientUuid)
    setPendingSales((current) =>
      current.filter((item) => item.clientUuid !== clientUuid),
    )
  }, [])

  const value = useMemo<OfflineContextValue>(() => {
    const pendingCount = pendingSales.filter(
      (item) => item.status === "pending" || item.status === "syncing",
    ).length
    const rejectedCount = pendingSales.filter(
      (item) => item.status === "rejected",
    ).length

    return {
      isOnline,
      pendingSales,
      pendingCount,
      rejectedCount,
      isSyncing,
      enqueueOfflineSale,
      syncNow,
      retrySale,
      discardSale,
    }
  }, [
    isOnline,
    pendingSales,
    isSyncing,
    enqueueOfflineSale,
    syncNow,
    retrySale,
    discardSale,
  ])

  return (
    <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>
  )
}

export function useOffline(): OfflineContextValue {
  const ctx = useContext(OfflineContext)
  if (!ctx) {
    throw new Error("useOffline debe usarse dentro de OfflineProvider.")
  }
  return ctx
}
