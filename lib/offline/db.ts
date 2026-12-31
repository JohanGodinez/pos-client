/**
 * Almacenamiento local en IndexedDB para el modo sin conexión de `/caja`:
 * - `catalog_cache`: caché de catálogo vendible, almacenes y saldos.
 * - `pending_sales`: cola persistente de ventas pendientes o rechazadas,
 *   indexada por `clientUuid` (idempotente).
 */
import type { CreateSaleInput } from "@/lib/api/sales";
import { getActiveTenantSlug } from "@/lib/tenant";

const DB_NAME_PREFIX = "tpv_offline_v1";
const DB_VERSION = 1;
const STORE_CACHE = "catalog_cache";
const STORE_PENDING_SALES = "pending_sales";

function getOfflineDbName(): string {
  const slug = getActiveTenantSlug();
  return slug ? `${DB_NAME_PREFIX}_${slug}` : DB_NAME_PREFIX;
}

export type OfflineSaleStatus = "pending" | "syncing" | "rejected";

export interface OfflinePendingSale {
  clientUuid: string;
  payload: CreateSaleInput;
  total: string;
  lineCount: number;
  warehouseName: string;
  queuedAt: string;
  status: OfflineSaleStatus;
  errorMessage: string | null;
  attempts: number;
}

interface CacheRecord<T = unknown> {
  key: string;
  updatedAt: string;
  data: T;
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(getOfflineDbName(), DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_PENDING_SALES)) {
        db.createObjectStore(STORE_PENDING_SALES, { keyPath: "clientUuid" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveOfflineCache<T>(key: string, data: T): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, "readwrite");
    const store = tx.objectStore(STORE_CACHE);
    const record: CacheRecord<T> = {
      key,
      updatedAt: new Date().toISOString(),
      data,
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function readOfflineCache<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) return null;

  return new Promise<T | null>((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, "readonly");
    const store = tx.objectStore(STORE_CACHE);
    const req = store.get(key);
    req.onsuccess = () => {
      const record = req.result as CacheRecord<T> | undefined;
      resolve(record ? record.data : null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function listPendingSales(): Promise<OfflinePendingSale[]> {
  const db = await openOfflineDb();
  if (!db) return [];

  return new Promise<OfflinePendingSale[]>((resolve, reject) => {
    const tx = db.transaction(STORE_PENDING_SALES, "readonly");
    const store = tx.objectStore(STORE_PENDING_SALES);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as OfflinePendingSale[]) ?? [];
      items.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function putPendingSale(item: OfflinePendingSale): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PENDING_SALES, "readwrite");
    tx.objectStore(STORE_PENDING_SALES).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deletePendingSale(clientUuid: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PENDING_SALES, "readwrite");
    tx.objectStore(STORE_PENDING_SALES).delete(clientUuid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
