"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/components/pos/layout/auth-provider";
import { FieldError } from "@/components/pos/shared/field-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { LoginTenantOption } from "@/lib/api/auth";
import { getErrorMessage, isAbortError } from "@/lib/api/client";
import { businessConfig } from "@/lib/config";
import { getSubdomainTenantSlug } from "@/lib/tenant";

type LoginErrors = {
  email?: string;
  password?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_LENGTH = 4096;
const EMPTY_SUBSCRIBE = () => () => {};

export default function LoginPage() {
  const router = useRouter();
  const { status, notice, login, clearNotice } = useAuth();
  const subdomainTenant = useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    getSubdomainTenantSlug,
    () => null,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [tenantOptions, setTenantOptions] = useState<
    LoginTenantOption[] | null
  >(null);
  const [selectingSlug, setSelectingSlug] = useState<string | null>(null);

  useEffect(() => {
    if (status === "authenticated") {
      router.replace("/");
    }
  }, [status, router]);

  function resetCredentials() {
    // Con `cacheComponents: true`, Next.js conserva la ruta en <Activity>:
    // se limpian credenciales antes de salir para no retenerlas en memoria.
    setPassword("");
    setShowPassword(false);
    setErrors({});
    setFormError(null);
    setTenantOptions(null);
    setSelectingSlug(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    const trimmedEmail = email.trim();
    const nextErrors: LoginErrors = {};
    if (trimmedEmail === "") {
      nextErrors.email = "El correo es obligatorio.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = "El correo no es válido.";
    }
    if (password === "") {
      nextErrors.password = "La contraseña es obligatoria.";
    } else if (password.length > MAX_PASSWORD_LENGTH) {
      nextErrors.password = `La contraseña no puede superar los ${MAX_PASSWORD_LENGTH} caracteres.`;
    }

    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    clearNotice();
    setSubmitting(true);

    try {
      const outcome = await login({ email: trimmedEmail, password });
      if (outcome.status === "select_tenant") {
        setTenantOptions(outcome.tenants);
        return;
      }

      resetCredentials();
      router.replace("/");
    } catch (error) {
      if (!isAbortError(error)) {
        setFormError(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSelectTenant(option: LoginTenantOption) {
    if (selectingSlug !== null) {
      return;
    }

    setFormError(null);
    setSelectingSlug(option.slug);

    try {
      const outcome = await login(
        { email: email.trim(), password },
        { tenantSlug: option.slug },
      );
      if (outcome.status === "authenticated") {
        resetCredentials();
        router.replace("/");
      }
    } catch (error) {
      if (!isAbortError(error)) {
        setFormError(getErrorMessage(error));
      }
    } finally {
      setSelectingSlug(null);
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[480px] gap-3 p-6">
        <CardHeader className="gap-2">
          <p className="text-sm leading-5 text-text-secondary">
            {subdomainTenant
              ? `${businessConfig.name} · ${subdomainTenant}`
              : businessConfig.name}
          </p>
          <CardTitle className="text-xl leading-7">
            {tenantOptions ? "Selecciona tu empresa" : "Iniciar sesión"}
          </CardTitle>
        </CardHeader>

        <CardContent>
          {tenantOptions ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm leading-5 text-text-secondary">
                Tu correo tiene acceso a más de una empresa. Elige en cuál
                deseas entrar:
              </p>

              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-tint p-3 text-sm leading-5 text-danger"
                >
                  <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                {tenantOptions.map((option) => {
                  const isLoading = selectingSlug === option.slug;
                  return (
                    <Button
                      key={option.slug}
                      type="button"
                      variant="secondary"
                      size="lg"
                      disabled={selectingSlug !== null}
                      className="h-auto w-full justify-between px-4 py-3 text-left"
                      onClick={() => void handleSelectTenant(option)}
                    >
                      <span className="flex items-center gap-3">
                        <Building2
                          className="size-5 shrink-0 text-text-secondary"
                          aria-hidden="true"
                        />
                        <span className="font-medium text-foreground">
                          {option.name}
                        </span>
                      </span>
                      {isLoading ? (
                        <Loader2
                          className="size-4 shrink-0 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronRight
                          className="size-4 shrink-0 text-text-secondary"
                          aria-hidden="true"
                        />
                      )}
                    </Button>
                  );
                })}
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={selectingSlug !== null}
                className="self-start"
                onClick={() => {
                  setTenantOptions(null);
                  setFormError(null);
                }}
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Volver al inicio de sesión
              </Button>
            </div>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={handleSubmit}
              noValidate
            >
              {notice ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-md border border-warning-border bg-warning-tint p-3 text-sm leading-5 text-warning"
                >
                  <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                  <span>{notice}</span>
                </div>
              ) : null}

              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-tint p-3 text-sm leading-5 text-danger"
                >
                  <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <Label htmlFor="email">Correo electrónico</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  disabled={submitting}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (errors.email) {
                      setErrors((current) => ({ ...current, email: undefined }));
                    }
                  }}
                  aria-invalid={errors.email ? true : undefined}
                  aria-describedby={errors.email ? "email-error" : undefined}
                />
                {errors.email ? (
                  <FieldError id="email-error">{errors.email}</FieldError>
                ) : null}
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="password">Contraseña</Label>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    className="pl-3 pr-16"
                    value={password}
                    disabled={submitting}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (errors.password) {
                        setErrors((current) => ({
                          ...current,
                          password: undefined,
                        }));
                      }
                    }}
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={
                      errors.password ? "password-error" : undefined
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={submitting}
                    className="absolute top-1/2 right-2 -translate-y-1/2"
                    aria-label={
                      showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                    }
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? (
                      <EyeOff className="size-5" aria-hidden="true" />
                    ) : (
                      <Eye className="size-5" aria-hidden="true" />
                    )}
                  </Button>
                </div>
                {errors.password ? (
                  <FieldError id="password-error">{errors.password}</FieldError>
                ) : null}
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={submitting}
                aria-busy={submitting || undefined}
              >
                {submitting ? (
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
                Iniciar sesión
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
