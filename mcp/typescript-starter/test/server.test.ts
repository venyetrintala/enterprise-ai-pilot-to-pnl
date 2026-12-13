/**
 * End-to-end tests: a real MCP client talks to the server over an
 * in-memory transport, exactly as Claude Desktop or Claude Code would
 * over stdio.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuditLogger, memorySink } from "../src/audit.js";
import { loadCatalog } from "../src/catalog.js";
import { createServer, MAX_RESULTS } from "../src/server.js";

let client: Client;
let close: () => Promise<void>;

beforeEach(async () => {
  const server = createServer(loadCatalog());
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test-client", version: "1.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  close = async () => {
    await client.close();
    await server.close();
  };
});

afterEach(async () => {
  await close();
});

function text(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const first = (result.content as Array<{ type: string; text?: string }>)[0];
  return first?.text ?? "";
}

describe("server", () => {
  it("advertises its tools as read-only, with input and output schemas", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["get_product", "list_categories", "search_products"]);
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.annotations?.destructiveHint).toBe(false);
      expect(tool.outputSchema).toBeDefined();
    }
  });

  it("returns instructions for the model", async () => {
    expect(client.getInstructions()).toMatch(/search_products/);
  });
});

describe("search_products", () => {
  it("returns structured results and a text summary", async () => {
    const result = await client.callTool({
      name: "search_products",
      arguments: { query: "security", in_stock_only: true },
    });
    expect(result.isError).toBeFalsy();
    const data = result.structuredContent as { total_matches: number; products: Array<{ sku: string }> };
    expect(data.products.map((p) => p.sku)).toEqual(["ACME-5001"]);
    expect(text(result)).toContain("ACME-5001");
  });

  it("uses a default limit of 10", async () => {
    const result = await client.callTool({ name: "search_products", arguments: {} });
    const data = result.structuredContent as { products: unknown[] };
    expect(data.products).toHaveLength(10);
  });

  it("rejects a limit above the maximum", async () => {
    const result = await client.callTool({ name: "search_products", arguments: { limit: MAX_RESULTS + 1 } });
    expect(result.isError).toBe(true);
  });

  it("rejects input of the wrong type", async () => {
    const result = await client.callTool({ name: "search_products", arguments: { max_price_usd: "cheap" } });
    expect(result.isError).toBe(true);
  });

  it("reports no matches without an error", async () => {
    const result = await client.callTool({ name: "search_products", arguments: { query: "submarine" } });
    expect(result.isError).toBeFalsy();
    expect(text(result)).toBe("No products matched.");
  });
});

describe("get_product", () => {
  it("returns a product by SKU", async () => {
    const result = await client.callTool({ name: "get_product", arguments: { sku: "ACME-4001" } });
    const data = result.structuredContent as { product: { name: string } };
    expect(data.product.name).toBe("USB-C Docking Station");
  });

  it("returns a helpful error for an unknown SKU", async () => {
    const result = await client.callTool({ name: "get_product", arguments: { sku: "ACME-9999" } });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/search_products/);
  });

  it("rejects a malformed SKU before it reaches the data layer", async () => {
    const result = await client.callTool({ name: "get_product", arguments: { sku: "'; DROP TABLE--" } });
    expect(result.isError).toBe(true);
  });
});

describe("list_categories", () => {
  it("lists the categories", async () => {
    const result = await client.callTool({ name: "list_categories", arguments: {} });
    const data = result.structuredContent as { categories: string[] };
    expect(data.categories).toContain("Security");
  });
});

describe("guard", () => {
  async function connectWith(server: ReturnType<typeof createServer>): Promise<Client> {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const c = new Client({ name: "guard-test", version: "1.0.0" });
    await Promise.all([server.connect(serverTransport), c.connect(clientTransport)]);
    return c;
  }

  it("audits local calls under the default client id", async () => {
    const sink = memorySink();
    const c = await connectWith(createServer(loadCatalog(), { audit: new AuditLogger(sink), defaultClientId: "local" }));
    await c.callTool({ name: "get_product", arguments: { sku: "ACME-9999" } });
    expect(sink.events()[0]).toMatchObject({ client_id: "local", tool: "get_product", outcome: "error" });
    await c.close();
  });

  it("hides internal error details from the client but logs them", async () => {
    const sink = memorySink();
    const broken = new Proxy([], {
      get() {
        throw new Error("database connection refused at 10.0.0.5");
      },
    }) as unknown as Parameters<typeof createServer>[0];
    const c = await connectWith(createServer(broken, { audit: new AuditLogger(sink) }));
    const result = await c.callTool({ name: "list_categories", arguments: {} });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).not.toContain("10.0.0.5");
    expect(sink.events()[0]?.detail).toMatch(/10\.0\.0\.5/);
    await c.close();
  });
});
