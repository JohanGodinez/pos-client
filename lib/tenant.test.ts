import { describe, expect, it } from "vitest";
import { extractSubdomainSlug, isValidTenantSlug } from "./tenant";

describe("lib/tenant", () => {
  it("extrae subdominio válido bajo el dominio base", () => {
    expect(extractSubdomainSlug("abarrotes.mitpv.com", "mitpv.com")).toBe(
      "abarrotes",
    );
    expect(extractSubdomainSlug("tienda-01.mitpv.com", "mitpv.com")).toBe(
      "tienda-01",
    );
  });

  it("ignora localhost, dominio raíz y subdominios reservados", () => {
    expect(extractSubdomainSlug("localhost", "mitpv.com")).toBeNull();
    expect(extractSubdomainSlug("mitpv.com", "mitpv.com")).toBeNull();
    expect(extractSubdomainSlug("www.mitpv.com", "mitpv.com")).toBeNull();
    expect(extractSubdomainSlug("api.mitpv.com", "mitpv.com")).toBeNull();
    expect(extractSubdomainSlug("a.b.mitpv.com", "mitpv.com")).toBeNull();
  });

  it("valida formato de slugs de empresa", () => {
    expect(isValidTenantSlug("abarrotes")).toBe(true);
    expect(isValidTenantSlug("ferreteria-sur")).toBe(true);
    expect(isValidTenantSlug("ab")).toBe(false);
    expect(isValidTenantSlug("www")).toBe(false);
    expect(isValidTenantSlug("con_guion")).toBe(false);
  });
});
