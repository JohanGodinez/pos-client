import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/components/pos/layout/auth-provider";
import { OfflineProvider } from "@/components/pos/layout/offline-provider";
import { SettingsProvider } from "@/components/pos/layout/settings-provider";
import { ToastProvider } from "@/components/pos/layout/toast-provider";
import { businessConfig } from "@/lib/config";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: businessConfig.name,
  description: "Punto de venta e inventario",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground">
        <ToastProvider>
          <SettingsProvider>
            <AuthProvider>
              <OfflineProvider>{children}</OfflineProvider>
            </AuthProvider>
          </SettingsProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
