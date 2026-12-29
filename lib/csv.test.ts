import { describe, expect, it } from "vitest";
import { buildCsvContent, parseCsv } from "./csv";

describe("lib/csv", () => {
  it("genera CSV con BOM UTF-8 y escapa comas y comillas dobles", () => {
    const csv = buildCsvContent(
      ["SKU", "Nombre", "Precio"],
      [
        ["CAF-1", 'Café "Premium", 250g', "120.50"],
        ["AZU-1", "Azúcar blanca", null],
      ],
    );

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Café ""Premium"", 250g"');
    expect(csv).toContain("AZU-1,Azúcar blanca,\r\n");
  });

  it("parsea RFC 4180 eliminando BOM, líneas vacías y respetando comillas", () => {
    const raw =
      '\uFEFFsku,nombre,precio_base\r\n' +
      'CAF-1,"Café ""Especial"", 250g",120.50\r\n' +
      "\r\n" +
      "TE-1,Té verde,45.00\n";

    const rows = parseCsv(raw);
    expect(rows).toEqual([
      ["sku", "nombre", "precio_base"],
      ["CAF-1", 'Café "Especial", 250g', "120.50"],
      ["TE-1", "Té verde", "45.00"],
    ]);
  });
});
