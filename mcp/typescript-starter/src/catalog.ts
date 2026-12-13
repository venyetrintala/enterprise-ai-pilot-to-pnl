/**
 * The sample data source: a small, fictional product catalog.
 *
 * In a real deployment, replace this module with a client for your own
 * system of record (a database, an internal API). Keep the same shape:
 * pure functions that take validated input and return plain data, so the
 * MCP layer stays thin and the business logic stays testable.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";

export const ProductSchema = z.object({
  sku: z.string(),
  name: z.string(),
  category: z.string(),
  description: z.string(),
  price_usd: z.number().nonnegative(),
  in_stock: z.boolean(),
  tags: z.array(z.string()),
});

export type Product = z.infer<typeof ProductSchema>;

const CatalogSchema = z.object({
  products: z.array(ProductSchema).min(1),
});

const DEFAULT_CATALOG = new URL("../data/catalog.json", import.meta.url);

/** Load and validate the catalog. Fails fast on bad data instead of serving it. */
export function loadCatalog(path: string | URL = DEFAULT_CATALOG): Product[] {
  const raw: unknown = JSON.parse(readFileSync(path, "utf-8"));
  const parsed = CatalogSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Catalog failed validation: ${z.prettifyError(parsed.error)}`);
  }
  const skus = new Set<string>();
  for (const p of parsed.data.products) {
    if (skus.has(p.sku)) throw new Error(`Catalog has duplicate SKU: ${p.sku}`);
    skus.add(p.sku);
  }
  return parsed.data.products;
}

export interface SearchOptions {
  query?: string;
  category?: string;
  maxPriceUsd?: number;
  inStockOnly?: boolean;
  limit: number;
}

export interface SearchResult {
  total_matches: number;
  products: Product[];
}

/**
 * Search the catalog. Every query word must appear in the product's name,
 * description or tags (case-insensitive). Results are ranked by how many
 * query words hit the name, then by name.
 */
export function searchProducts(catalog: Product[], opts: SearchOptions): SearchResult {
  const words = (opts.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const category = opts.category?.toLowerCase();

  const matches = catalog.filter((p) => {
    if (category && p.category.toLowerCase() !== category) return false;
    if (opts.maxPriceUsd !== undefined && p.price_usd > opts.maxPriceUsd) return false;
    if (opts.inStockOnly && !p.in_stock) return false;
    const haystack = [p.name, p.description, ...p.tags].join(" ").toLowerCase();
    return words.every((w) => haystack.includes(w));
  });

  const nameHits = (p: Product) => words.filter((w) => p.name.toLowerCase().includes(w)).length;
  matches.sort((a, b) => nameHits(b) - nameHits(a) || a.name.localeCompare(b.name));

  return { total_matches: matches.length, products: matches.slice(0, opts.limit) };
}

export function getProduct(catalog: Product[], sku: string): Product | undefined {
  const wanted = sku.trim().toUpperCase();
  return catalog.find((p) => p.sku.toUpperCase() === wanted);
}

export function listCategories(catalog: Product[]): string[] {
  return [...new Set(catalog.map((p) => p.category))].sort();
}
