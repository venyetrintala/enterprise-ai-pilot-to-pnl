/**
 * Builds the MCP server and registers its tools.
 *
 * Patterns worth keeping when you adapt this:
 * - Every input is validated with a schema, with limits (lengths, ranges).
 * - Every tool returns structured content plus a short text summary, so it
 *   works with clients that read either.
 * - Read-only tools say so in their annotations, so clients can auto-approve
 *   them safely.
 * - "Not found" is a normal result with isError, not a thrown exception.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getProduct, listCategories, type Product, ProductSchema, searchProducts } from "./catalog.js";

export const SERVER_NAME = "enterprise-mcp-starter";
export const SERVER_VERSION = "0.1.0";
export const MAX_RESULTS = 25;

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

function formatPrice(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

function oneLine(p: Product): string {
  const stock = p.in_stock ? "in stock" : "out of stock";
  return `${p.sku} · ${p.name} · ${formatPrice(p.price_usd)} · ${stock}`;
}

export function createServer(catalog: Product[]): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        "Read-only access to a sample product catalog. Use search_products to find items, " +
        "get_product for full details by SKU, and list_categories to see valid category names.",
    },
  );

  server.registerTool(
    "search_products",
    {
      title: "Search products",
      description:
        "Search the product catalog by keywords, with optional filters for category, maximum price " +
        "and stock. Returns matching products, best matches first.",
      inputSchema: {
        query: z
          .string()
          .trim()
          .max(200)
          .optional()
          .describe("Keywords to match against name, description and tags. Leave empty to browse."),
        category: z.string().trim().max(50).optional().describe("Exact category name; see list_categories."),
        max_price_usd: z.number().positive().max(1_000_000).optional().describe("Highest price to include."),
        in_stock_only: z.boolean().default(false).describe("Only return items that are in stock."),
        limit: z.number().int().min(1).max(MAX_RESULTS).default(10).describe("Maximum results to return."),
      },
      outputSchema: {
        total_matches: z.number().int(),
        products: z.array(ProductSchema),
      },
      annotations: READ_ONLY,
    },
    async ({ query, category, max_price_usd, in_stock_only, limit }) => {
      const result = searchProducts(catalog, {
        query,
        category,
        maxPriceUsd: max_price_usd,
        inStockOnly: in_stock_only,
        limit,
      });
      const header =
        result.total_matches === 0
          ? "No products matched."
          : `${result.total_matches} match(es); showing ${result.products.length}.`;
      return {
        content: [{ type: "text", text: [header, ...result.products.map(oneLine)].join("\n") }],
        structuredContent: { ...result },
      };
    },
  );

  server.registerTool(
    "get_product",
    {
      title: "Get product",
      description: "Get full details for one product by its SKU, for example ACME-1001.",
      inputSchema: {
        sku: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9-]{3,32}$/, "SKU must be 3-32 letters, digits or hyphens")
          .describe("The product SKU."),
      },
      outputSchema: { product: ProductSchema },
      annotations: READ_ONLY,
    },
    async ({ sku }) => {
      const product = getProduct(catalog, sku);
      if (!product) {
        return {
          isError: true,
          content: [{ type: "text", text: `No product with SKU ${sku}. Use search_products to find one.` }],
        };
      }
      return {
        content: [{ type: "text", text: `${oneLine(product)}\n${product.description}` }],
        structuredContent: { product },
      };
    },
  );

  server.registerTool(
    "list_categories",
    {
      title: "List categories",
      description: "List the product categories in the catalog.",
      outputSchema: { categories: z.array(z.string()) },
      annotations: READ_ONLY,
    },
    async () => {
      const categories = listCategories(catalog);
      return {
        content: [{ type: "text", text: categories.join("\n") }],
        structuredContent: { categories },
      };
    },
  );

  return server;
}
