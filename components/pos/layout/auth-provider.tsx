"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  getMe,
  loginRequest,
  type AuthUser,
  type LoginInput,
  type LoginTenantOption,
  type Permission,
} from "@/lib/api/auth";
import {
  ApiError,
  getErrorMessage,
  isAbortError,
  onUnauthorized,
} from "@/lib/api/client";
import {
  clearAccessToken,
  getAccessToken,
  getAccessTokenStorageKey,
  setAccessToken,
  syncAccessTokenFromStorage,
} from "@/lib/auth/token";
import { getSubdomainTenantSlug, setStoredTenantSlug } from "@/lib/tenant";

const SESSION_EXPIRED_NOTICE =
  "Tu sesión ha caducado. Inicia sesión de nuevo.";

type AuthState =
  | { status: "loading"; user: null; error: null; notice: null }
  | { status: "authenticated"; user: AuthUser; error: null; notice: null }
  | { status: "unauthenticated"; user: null; error: null; notice: string | null }
  | { status: "error"; user: null; error: string; notice: null };

export type LoginOutcome =
  | { status: "authenticated"; user: AuthUser }
  | { status: "select_tenant"; tenants: LoginTenantOption[] };

export interface AuthContextValue {
  status: AuthState["status"];
  user: AuthUser | null;
  error: string | null;
  notice: string | null;
  login: (
    input: LoginInput,
    options?: { tenantSlug?: string },
  ) => Promise<LoginOutcome>;
  logout: () => void;
  retrySession: () => void;
  refreshSession: () => Promise<AuthUser | null>;
  hasPermission: (permission: Permission) => boolean;
  hasAnyPermission: (permissions: readonly Permission[]) => boolean;
  clearNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LOADING_STATE: AuthState = {
  status: "loading",
  user: null,
  error: null,
  notice: null,
};

function isOnLoginRoute(): boolean {
  return (
    typeof window !== "undefined" && window.location.pathname === "/login"
  );
}

/**
 * Proveedor de sesión JWT para toda la aplicación.
 *
 * - Hidrata la sesión con `GET /auth/me` solo en el cliente para ser
 *   compatible con `cacheComponents: true` y evitar desajustes de hidratación.
 * - Escucha respuestas `401` del cliente HTTP compartido y eventos `storage`
 *   entre pestañas para cerrar sesión y redirigir a `/login`.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<AuthState>(LOADING_STATE);
  const generationRef = useRef(0);
  const hydrationAbortRef = useRef<AbortController | null>(null);

  const abortHydration = useCallback(() => {
    hydrationAbortRef.current?.abort();
    hydrationAbortRef.current = null;
  }, []);

  const hydrateSession = useCallback(
    async (options?: { markLoading?: boolean }) => {
      abortHydration();
      const generation = ++generationRef.current;

      const token = getAccessToken();
      if (token === null) {
        if (generation === generationRef.current) {
          setState({
            status: "unauthenticated",
            user: null,
            error: null,
            notice: null,
          });
        }
        return;
      }

      if (options?.markLoading) {
        setState(LOADING_STATE);
      }

      const controller = new AbortController();
      hydrationAbortRef.current = controller;

      try {
        const user = await getMe(controller.signal);
        if (generation !== generationRef.current) {
          return;
        }
        hydrationAbortRef.current = null;
        setState({
          status: "authenticated",
          user,
          error: null,
          notice: null,
        });
      } catch (error) {
        if (isAbortError(error) || generation !== generationRef.current) {
          return;
        }
        hydrationAbortRef.current = null;

        if (error instanceof ApiError && error.statusCode === 401) {
          clearAccessToken();
          setState({
            status: "unauthenticated",
            user: null,
            error: null,
            notice: isOnLoginRoute() ? null : SESSION_EXPIRED_NOTICE,
          });
          if (!isOnLoginRoute()) {
            router.replace("/login");
          }
          return;
        }

        // Ante fallo de red o 5xx se conserva el token para poder reintentar.
        setState({
          status: "error",
          user: null,
          error: getErrorMessage(error),
          notice: null,
        });
      }
    },
    [abortHydration, router],
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        void hydrateSession();
      }
    });

    return () => {
      cancelled = true;
      abortHydration();
    };
  }, [abortHydration, hydrateSession]);

  useEffect(() => {
    return onUnauthorized(() => {
      abortHydration();
      generationRef.current += 1;
      clearAccessToken();
      setState({
        status: "unauthenticated",
        user: null,
        error: null,
        notice: SESSION_EXPIRED_NOTICE,
      });
      if (!isOnLoginRoute()) {
        router.replace("/login");
      }
    });
  }, [abortHydration, router]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== getAccessTokenStorageKey() && event.key !== null) {
        return;
      }

      const nextToken = syncAccessTokenFromStorage();
      if (nextToken === null) {
        abortHydration();
        generationRef.current += 1;
        setState({
          status: "unauthenticated",
          user: null,
          error: null,
          notice: null,
        });
        if (!isOnLoginRoute()) {
          router.replace("/login");
        }
        return;
      }

      void hydrateSession({ markLoading: true });
    }

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, [abortHydration, hydrateSession, router]);

  const login = useCallback(
    async (
      input: LoginInput,
      options?: { tenantSlug?: string },
    ): Promise<LoginOutcome> => {
      abortHydration();
      const generation = ++generationRef.current;

      const response = await loginRequest(input, {
        tenantSlug: options?.tenantSlug,
      });

      if (generation !== generationRef.current) {
        throw new DOMException("Inicio de sesión cancelado.", "AbortError");
      }

      if ("requiresTenantSelection" in response && response.requiresTenantSelection) {
        return {
          status: "select_tenant",
          tenants: response.tenants,
        };
      }

      const accessToken = "accessToken" in response ? response.accessToken : "";
      if (typeof accessToken !== "string" || accessToken.trim() === "") {
        throw new ApiError("La respuesta de autenticación no es válida.", 500);
      }

      const resolvedSlug =
        ("tenant" in response ? response.tenant?.slug : undefined) ??
        options?.tenantSlug;
      if (resolvedSlug && !getSubdomainTenantSlug()) {
        setStoredTenantSlug(resolvedSlug);
      }

      setAccessToken(accessToken);

      try {
        const user = await getMe();
        if (generation !== generationRef.current) {
          throw new DOMException("Inicio de sesión cancelado.", "AbortError");
        }

        setState({
          status: "authenticated",
          user,
          error: null,
          notice: null,
        });
        return { status: "authenticated", user };
      } catch (error) {
        if (generation === generationRef.current) {
          clearAccessToken();
          setState({
            status: "unauthenticated",
            user: null,
            error: null,
            notice: null,
          });
        }
        throw error;
      }
    },
    [abortHydration],
  );

  const logout = useCallback(() => {
    abortHydration();
    generationRef.current += 1;
    clearAccessToken();
    if (!getSubdomainTenantSlug()) {
      setStoredTenantSlug("");
    }
    setState({
      status: "unauthenticated",
      user: null,
      error: null,
      notice: null,
    });
    router.replace("/login");
  }, [abortHydration, router]);

  const retrySession = useCallback(() => {
    void hydrateSession({ markLoading: true });
  }, [hydrateSession]);

  /** Refresca `GET /auth/me` en caliente sin mostrar la pantalla de carga. */
  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    const token = getAccessToken();
    if (token === null) {
      return null;
    }

    abortHydration();
    const generation = ++generationRef.current;

    const controller = new AbortController();
    hydrationAbortRef.current = controller;

    try {
      const user = await getMe(controller.signal);
      if (generation !== generationRef.current) {
        return null;
      }
      hydrationAbortRef.current = null;
      setState({
        status: "authenticated",
        user,
        error: null,
        notice: null,
      });
      return user;
    } catch (error) {
      if (isAbortError(error) || generation !== generationRef.current) {
        return null;
      }
      hydrationAbortRef.current = null;

      if (error instanceof ApiError && error.statusCode === 401) {
        clearAccessToken();
        setState({
          status: "unauthenticated",
          user: null,
          error: null,
          notice: isOnLoginRoute() ? null : SESSION_EXPIRED_NOTICE,
        });
        if (!isOnLoginRoute()) {
          router.replace("/login");
        }
      }
      return null;
    }
  }, [abortHydration, router]);

  const hasPermission = useCallback(
    (permission: Permission): boolean =>
      state.user !== null && state.user.permissions.includes(permission),
    [state.user],
  );

  const hasAnyPermission = useCallback(
    (permissions: readonly Permission[]): boolean =>
      state.user !== null &&
      permissions.some((permission) =>
        state.user.permissions.includes(permission),
      ),
    [state.user],
  );

  const clearNotice = useCallback(() => {
    setState((current) =>
      current.status === "unauthenticated" && current.notice !== null
        ? { ...current, notice: null }
        : current,
    );
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      user: state.user,
      error: state.error,
      notice: state.notice,
      login,
      logout,
      retrySession,
      refreshSession,
      hasPermission,
      hasAnyPermission,
      clearNotice,
    }),
    [
      state,
      login,
      logout,
      retrySession,
      refreshSession,
      hasPermission,
      hasAnyPermission,
      clearNotice,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Hook para leer el estado de autenticación y ejecutar login/logout. */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error("useAuth debe usarse dentro de AuthProvider.");
  }
  return context;
}
