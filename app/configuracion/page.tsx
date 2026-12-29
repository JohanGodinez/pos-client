import { AppShell } from "@/components/pos/layout/app-shell";
import { BusinessSettingsForm } from "@/components/pos/settings/business-settings-form";

export default function ConfiguracionPage() {
  return (
    <AppShell activeId="configuracion">
      <BusinessSettingsForm />
    </AppShell>
  );
}
