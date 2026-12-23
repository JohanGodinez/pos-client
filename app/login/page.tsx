"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { businessConfig } from "@/lib/config";

type LoginErrors = {
  username?: string;
  password?: string;
};

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: LoginErrors = {};
    if (username.trim() === "") {
      nextErrors.username = "Introduce tu usuario.";
    }
    if (password === "") {
      nextErrors.password = "Introduce tu contraseña.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    // La autenticación real (sesión, token y permisos) llega con `pos-api`;
    // de momento se navega al dashboard sin validar credenciales.
    router.push("/");
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[480px] gap-3 p-6">
        <CardHeader className="gap-2">
          <p className="text-sm leading-5 text-text-secondary">
            {businessConfig.name}
          </p>
          <CardTitle className="text-xl leading-7">Iniciar sesión</CardTitle>
        </CardHeader>

        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
            <div className="flex flex-col gap-2">
              <Label htmlFor="username">Usuario</Label>
              <Input
                id="username"
                name="username"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                aria-invalid={errors.username ? true : undefined}
                aria-describedby={errors.username ? "username-error" : undefined}
              />
              {errors.username ? (
                <p
                  id="username-error"
                  role="alert"
                  className="flex items-center gap-2 text-xs leading-4 text-danger"
                >
                  <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                  {errors.username}
                </p>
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
                  onChange={(event) => setPassword(event.target.value)}
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={errors.password ? "password-error" : undefined}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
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
                <p
                  id="password-error"
                  role="alert"
                  className="flex items-center gap-2 text-xs leading-4 text-danger"
                >
                  <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                  {errors.password}
                </p>
              ) : null}
            </div>

            <Button type="submit" size="lg" className="w-full">
              Iniciar sesión
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
