/**
 * End-to-end tests for remote mode: a real MCP client calls the server
 * over HTTP on a random local port.
 */
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuditLogger, memorySink } from "../src/audit.js";
import { hashKey, parseApiKeys } from "../src/auth.js";
import { loadCatalog } from "../src/catalog.js";
import { createHttpApp, MAX_BODY_BYTES } from "../src/http.js";
import { TokenBucketLimiter } from "../src/rateLimit.js";

const KEY = "mcp_http-test-key-000000000001";
const catalog = loadCatalog();

let app: Server;
let base: string;
let sink: ReturnType<typeof memorySink>;

async function start(limiterCapacity = 100): Promise<void> {
  sink = memorySink();
  app = createHttpApp({
    catalog,
    apiKeys: parseApiKeys(`analyst:${hashKey(KEY)}`),
    audit: new AuditLogger(sink),
    limiter: new TokenBucketLimiter({ capacity: limiterCapacity, refillPerSecond: 0.001 }),
  });
  await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

async function connect(key = KEY): Promise<Client> {
  const client = new Client({ name: "http-test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${key}` } },
  });
  await client.connect(transport);
  return client;
}

beforeEach(async () => start());
afterEach(async () => {
  app.closeAllConnections();
  await new Promise<void>((resolve) => app.close(() => resolve()));
});

describe("http transport", () => {
  it("refuses to start without API keys", () => {
    expect(() => createHttpApp({ catalog, apiKeys: [] })).toThrow(/requires at least one API key/);
  });

  it("serves tool calls to an authenticated client and audits them with its id", async () => {
    const client = await connect();
    const result = await client.callTool({ name: "get_product", arguments: { sku: "ACME-1001" } });
    expect(result.isError).toBeFalsy();
    await client.close();

    const calls = sink.events().filter((e) => e.event === "tool_call");
    expect(calls).toContainEqual(
      expect.objectContaining({ client_id: "analyst", tool: "get_product", outcome: "ok", args: { sku: "ACME-1001" } }),
    );
  });

  it("rejects a missing key with 401 and audits the denial", async () => {
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toMatch(/Bearer/);
    expect(sink.events()).toContainEqual(expect.objectContaining({ outcome: "auth_denied", detail: "missing key" }));
  });

  it("rejects a wrong key, and never writes any key to the audit log", async () => {
    await expect(connect("mcp_wrong-key-0000000000000000")).rejects.toThrow();
    expect(sink.lines.join("")).not.toContain("mcp_");
  });

  it("rate-limits per client and audits it", async () => {
    await new Promise<void>((resolve) => app.close(() => resolve()));
    await start(2);
    const client = await connect();
    const results = [];
    for (let i = 0; i < 3; i++) {
      results.push(await client.callTool({ name: "list_categories", arguments: {} }));
    }
    expect(results.map((r) => Boolean(r.isError))).toEqual([false, false, true]);
    expect(JSON.stringify(results[2]?.content)).toMatch(/Rate limit exceeded/);
    expect(sink.events()).toContainEqual(expect.objectContaining({ client_id: "analyst", outcome: "rate_limited" }));
    await client.close();
  });

  it("rejects oversized bodies with 413", async () => {
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: `{"pad":"${"x".repeat(MAX_BODY_BYTES)}"}`,
    });
    expect(res.status).toBe(413);
  });

  it("rejects invalid JSON with 400", async () => {
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: "{not json",
    });
    expect(res.status).toBe(400);
  });

  it("throttles repeated failed authentication without logging each attempt", async () => {
    const throttled = createHttpApp({
      catalog,
      apiKeys: parseApiKeys(`analyst:${hashKey(KEY)}`),
      audit: new AuditLogger(sink),
      authFailureLimiter: new TokenBucketLimiter({ capacity: 3, refillPerSecond: 0.001 }),
    });
    await new Promise<void>((resolve) => throttled.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(throttled.address() as AddressInfo).port}/mcp`;
    const statuses = [];
    for (let i = 0; i < 5; i++) {
      statuses.push((await fetch(url, { method: "POST", headers: { Authorization: "Bearer mcp_wrong-key-000000000000" } })).status);
    }
    expect(statuses).toEqual([401, 401, 401, 429, 429]);
    const denials = sink.events().filter((e) => e.outcome === "auth_denied");
    expect(denials).toHaveLength(3);

    // A valid key still works while failures are throttled.
    const ok = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    expect(ok.status).toBe(200);
    throttled.closeAllConnections();
    await new Promise<void>((resolve) => throttled.close(() => resolve()));
  });

  it("answers health checks without a key, and 404s unknown paths", async () => {
    expect((await fetch(`${base}/healthz`)).status).toBe(200);
    expect((await fetch(`${base}/admin`)).status).toBe(404);
  });

  it("allows only POST on /mcp", async () => {
    const res = await fetch(`${base}/mcp`, { headers: { Authorization: `Bearer ${KEY}` } });
    expect(res.status).toBe(405);
  });

  it("blocks unexpected Host headers when allowedHosts is set", async () => {
    const guarded = createHttpApp({
      catalog,
      apiKeys: parseApiKeys(`analyst:${hashKey(KEY)}`),
      allowedHosts: ["mcp.example.com"],
    });
    await new Promise<void>((resolve) => guarded.listen(0, "127.0.0.1", resolve));
    const port = (guarded.address() as AddressInfo).port;
    const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}` },
      body: "{}",
    });
    expect(res.status).toBe(403);
    guarded.closeAllConnections();
  });

  it("accepts an allowed host written as a URL, and logs rejected hosts", async () => {
    const auditSink = memorySink();
    const allowedHosts = ["mcp.example.com"];
    const guarded = createHttpApp({
      catalog,
      apiKeys: parseApiKeys(`analyst:${hashKey(KEY)}`),
      allowedHosts,
      audit: new AuditLogger(auditSink),
    });
    await new Promise<void>((resolve) => guarded.listen(0, "127.0.0.1", resolve));
    const port = (guarded.address() as AddressInfo).port;
    const url = `http://127.0.0.1:${port}/mcp`;

    expect((await fetch(url, { method: "POST", body: "{}" })).status).toBe(403);
    expect(auditSink.events()).toContainEqual(
      expect.objectContaining({ detail: expect.stringContaining(`host not allowed: 127.0.0.1:${port}`) }),
    );

    // Written as a full URL with a trailing slash, it still matches. 401 = host passed, key missing.
    allowedHosts.push(`https://127.0.0.1:${port}/`);
    expect((await fetch(url, { method: "POST", body: "{}" })).status).toBe(401);
    guarded.closeAllConnections();
    await new Promise<void>((resolve) => guarded.close(() => resolve()));
  });
});
