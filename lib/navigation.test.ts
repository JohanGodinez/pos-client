import { describe, expect, it } from "vitest";
import { isNavItemVisible, navItems } from "./navigation";

describe("lib/navigation", () => {
  it("muestra Panel siempre y oculta módulos sin permiso", () => {
    const panel = navItems.find((i) => i.id === "panel")!;
    const usuarios = navItems.find((i) => i.id === "usuarios")!;
    const configuracion = navItems.find((i) => i.id === "configuracion")!;
    const caja = navItems.find((i) => i.id === "caja")!;

    expect(isNavItemVisible(panel, [])).toBe(true);
    expect(isNavItemVisible(usuarios, ["sales:create", "cash:read"])).toBe(false);
    expect(isNavItemVisible(configuracion, ["users:read"])).toBe(false);
    expect(isNavItemVisible(configuracion, ["users:update"])).toBe(true);
    expect(isNavItemVisible(caja, ["sales:create"])).toBe(true);
    expect(isNavItemVisible(caja, ["inventory:read"])).toBe(false);
  });
});
