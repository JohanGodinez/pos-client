import { describe, expect, it } from "vitest";
import { formatMoney, formatQuantity } from "./format";

describe("lib/format", () => {
  it("formatea importes positivos, cero, negativos y con signo explícito", () => {
    expect(formatMoney("1250.50")).toContain("1,250.50");
    expect(formatMoney("0.00")).toContain("0.00");
    expect(formatMoney("15.00", { showSign: true }).startsWith("+")).toBe(true);
    expect(formatMoney("-15.00", { showSign: true }).startsWith("\u2212")).toBe(
      true,
    );
    expect(formatMoney("no-valido")).toBe("—");
  });

  it("formatea cantidades y devuelve guion largo para valores inválidos", () => {
    expect(formatQuantity("12.500", 3)).toBe("12.5");
    expect(formatQuantity(42)).toBe("42");
    expect(formatQuantity("")).toBe("—");
  });
});
