"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  getBusinessSettings,
  type BusinessSettings,
} from "@/lib/api/settings";
import { businessConfig } from "@/lib/config";

const FALLBACK_SETTINGS: BusinessSettings = {
  businessName: businessConfig.name,
  taxId: null,
  phone: null,
  address: null,
  currencyCode: businessConfig.currency,
  currencySymbol: "$",
  timeZone: businessConfig.timeZone,
  receiptFooter: "¡Gracias por su compra!",
  updatedAt: "",
};

interface SettingsContextValue {
  settings: BusinessSettings;
  loaded: boolean;
  setSettings: (next: BusinessSettings) => void;
  refresh: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: FALLBACK_SETTINGS,
  loaded: false,
  setSettings: () => {},
  refresh: async () => {},
});

/** Carga y comparte la configuración editable del negocio en toda la app. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<BusinessSettings>(FALLBACK_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await getBusinessSettings();
      setSettings(data);
      setLoaded(true);
    } catch {
      // Mantiene los valores de respaldo si la API no está disponible.
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    getBusinessSettings(controller.signal)
      .then((data) => {
        if (active) {
          setSettings(data);
          setLoaded(true);
        }
      })
      .catch(() => {
        // Sin conexión o arranque inicial: usar respaldo local.
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, loaded, setSettings, refresh }),
    [settings, loaded, refresh],
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useBusinessSettings(): SettingsContextValue {
  return useContext(SettingsContext);
}
