import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getProduct, listCategories, loadCatalog, searchProducts } from "../src/catalog.js";

const catalog = loadCatalog();

function writeCatalog(data: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), "catalog-"));
  const path = join(dir, "catalog.json");
  writeFileSync(path, JSON.stringify(data));
  return path;
}

describe("loadCatalog", () => {
  it("loads the sample catalog", () => {
    expect(catalog.length).toBeGreaterThanOrEqual(10);
  });

  it("rejects invalid products", () => {
    const path = writeCatalog({ products: [{ sku: "X-1", name: "Bad", price_usd: -1 }] });
    expect(() => loadCatalog(path)).toThrow(/validation/);
  });

  it("rejects duplicate SKUs", () => {
    const p = { sku: "DUP-1", name: "A", category: "C", description: "d", price_usd: 1, in_stock: true, tags: [] };
    expect(() => loadCatalog(writeCatalog({ products: [p, p] }))).toThrow(/duplicate SKU/);
  });
});

describe("searchProducts", () => {
  it("requires every query word to match", () => {
    const { products } = searchProducts(catalog, { query: "wireless calls", limit: 25 });
    expect(products.map((p) => p.sku).sort()).toEqual(["ACME-2001", "ACME-2002"]);
  });

  it("ranks name matches first", () => {
    const { products } = searchProducts(catalog, { query: "camera", limit: 25 });
    expect(products[0]?.name).toBe("Meeting Room Camera Bar");
  });

  it("filters by category case-insensitively, price and stock", () => {
    const { products } = searchProducts(catalog, {
      category: "furniture",
      maxPriceUsd: 400,
      inStockOnly: true,
      limit: 25,
    });
    expect(products.map((p) => p.sku)).toEqual(["ACME-1002"]);
  });

  it("applies the limit but reports the total", () => {
    const result = searchProducts(catalog, { limit: 3 });
    expect(result.products).toHaveLength(3);
    expect(result.total_matches).toBe(catalog.length);
  });

  it("returns nothing for unknown words", () => {
    expect(searchProducts(catalog, { query: "submarine", limit: 10 }).total_matches).toBe(0);
  });
});

describe("getProduct and listCategories", () => {
  it("finds a product by SKU regardless of case and spaces", () => {
    expect(getProduct(catalog, " acme-1001 ")?.name).toBe("Standing Desk Pro");
  });

  it("returns undefined for an unknown SKU", () => {
    expect(getProduct(catalog, "NOPE-0000")).toBeUndefined();
  });

  it("lists categories sorted and unique", () => {
    expect(listCategories(catalog)).toEqual(["Accessories", "Audio", "Furniture", "Security", "Video"]);
  });
});
