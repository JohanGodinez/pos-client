import { describe, expect, it } from "vitest";
import {
  compareDecimals,
  computeSaleLineAmounts,
  computeSaleTotals,
  divideDecimalByInteger,
  incrementQuantityString,
  normalizeDecimalString,
  resolveMaxDiscountPercent,
  subtractDecimals,
  sumDecimals,
  validateDecimal,
  validateQuantity,
} from "./decimal";

describe("lib/decimal", () => {
  it("valida y normaliza importes y tasas de impuesto sin usar number", () => {
    expect(validateDecimal("125.50", "amount")).toBeNull();
    expect(validateDecimal("", "amount")).toBeNull();
    expect(validateDecimal("12.345", "amount")).not.toBeNull();
    expect(validateDecimal("-1.00", "amount")).not.toBeNull();

    expect(normalizeDecimalString("")).toBe("0.00");
    expect(normalizeDecimalString("42")).toBe("42.00");
    expect(normalizeDecimalString("42.5")).toBe("42.50");
  });

  it("valida e incrementa cantidades con 3 decimales", () => {
    expect(validateQuantity("1.000")).toBeNull();
    expect(validateQuantity("0")).not.toBeNull();
    expect(validateQuantity("2.500")).toBeNull();
    expect(incrementQuantityString("1.000")).toBe("2.000");
    expect(incrementQuantityString("2.500")).toBe("3.500");
  });

  it("ejecuta aritmética exacta (suma, resta, comparación y división entera)", () => {
    expect(sumDecimals(["0.10", "0.20"])).toBe("0.30");
    expect(subtractDecimals("100.00", "35.45")).toBe("64.55");
    expect(compareDecimals("10.00", "10.0")).toBe(0);
    expect(compareDecimals("9.99", "10.00")).toBe(-1);
    expect(divideDecimalByInteger("100.00", 3)).toBe("33.33");
  });

  it("calcula líneas y totales de venta con descuentos e impuestos", () => {
    const line = computeSaleLineAmounts({
      quantity: "2.000",
      unitPrice: "50.00",
      discountAmount: "10.00",
      taxRate: "15.00",
    });

    expect(line.gross).toBe("100.00");
    expect(line.discountAmount).toBe("10.00");
    expect(line.taxAmount).toBe("13.50");
    expect(line.lineTotal).toBe("103.50");
    expect(line.exceedsGross).toBe(false);

    const totals = computeSaleTotals(
      [
        {
          quantity: "2.000",
          unitPrice: "50.00",
          discountAmount: "10.00",
          taxRate: "15.00",
        },
      ],
      "0.00",
    );
    expect(totals.subtotal).toBe("100.00");
    expect(totals.discountTotal).toBe("10.00");
    expect(totals.taxTotal).toBe("13.50");
    expect(totals.total).toBe("103.50");
  });

  it("resuelve el límite máximo de descuento según los roles del usuario", () => {
    const limits = { cajero: "5.00", supervisor: "20.00", admin: "100.00" };
    expect(resolveMaxDiscountPercent(["cajero"], limits)).toBe("5.00");
    expect(resolveMaxDiscountPercent(["cajero", "supervisor"], limits)).toBe(
      "20.00",
    );
    expect(resolveMaxDiscountPercent(["bodeguero"], limits)).toBe("0.00");
  });
});
