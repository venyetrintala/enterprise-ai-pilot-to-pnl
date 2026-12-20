import { describe, expect, it } from "vitest";
import { AuditLogger, memorySink, sanitize } from "../src/audit.js";
import { authenticate, hashKey, parseApiKeys } from "../src/auth.js";
import { loadConfig, normalizeHost } from "../src/config.js";
import { TokenBucketLimiter } from "../src/rateLimit.js";

const KEY_A = "mcp_test-key-for-client-a-0001";
const KEY_B = "mcp_test-key-for-client-b-0002";
const CONFIG = `client-a:${hashKey(KEY_A)}, client-b:${hashKey(KEY_B)}`;

describe("auth", () => {
  const keys = parseApiKeys(CONFIG);

  it("maps a valid bearer key to its client id", () => {
    expect(authenticate(`Bearer ${KEY_A}`, keys)).toBe("client-a");
    expect(authenticate(`bearer ${KEY_B}`, keys)).toBe("client-b");
  });

  it("rejects missing, malformed and unknown keys", () => {
    expect(authenticate(undefined, keys)).toBeNull();
    expect(authenticate(KEY_A, keys)).toBeNull();
    expect(authenticate("Bearer short", keys)).toBeNull();
    expect(authenticate("Bearer mcp_not-a-real-key-000000", keys)).toBeNull();
    expect(authenticate(`Basic ${KEY_A}`, keys)).toBeNull();
  });

  it("rejects bad config at startup", () => {
    expect(() => parseApiKeys("client-a:not-a-hash")).toThrow(/Invalid/);
    expect(() => parseApiKeys(`bad id!:${hashKey(KEY_A)}`)).toThrow(/Invalid/);
    expect(() => parseApiKeys(`dup:${hashKey(KEY_A)},dup:${hashKey(KEY_B)}`)).toThrow(/Duplicate/);
  });

  it("treats empty config as no keys", () => {
    expect(parseApiKeys(undefined)).toEqual([]);
    expect(parseApiKeys(" , ")).toEqual([]);
  });

  it("never stores the key itself", () => {
    expect(JSON.stringify(parseApiKeys(CONFIG))).not.toContain(KEY_A);
  });
});

describe("rate limiter", () => {
  it("allows a burst up to capacity, then refuses with a retry hint", () => {
    let now = 0;
    const limiter = new TokenBucketLimiter({ capacity: 3, refillPerSecond: 0.5, now: () => now });
    expect([1, 2, 3].map(() => limiter.take("a").allowed)).toEqual([true, true, true]);
    const refused = limiter.take("a");
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBe(2);
    now = 2000;
    expect(limiter.take("a").allowed).toBe(true);
  });

  it("keeps a separate bucket per client", () => {
    const limiter = new TokenBucketLimiter({ capacity: 1, refillPerSecond: 1, now: () => 0 });
    expect(limiter.take("a").allowed).toBe(true);
    expect(limiter.take("a").allowed).toBe(false);
    expect(limiter.take("b").allowed).toBe(true);
  });

  it("never refills above capacity", () => {
    let now = 0;
    const limiter = new TokenBucketLimiter({ capacity: 2, refillPerSecond: 10, now: () => now });
    limiter.take("a");
    now = 60_000;
    expect(limiter.take("a").remaining).toBe(1);
  });

  it("rejects invalid settings", () => {
    expect(() => new TokenBucketLimiter({ capacity: 0, refillPerSecond: 1 })).toThrow();
    expect(() => new TokenBucketLimiter({ capacity: 1, refillPerSecond: 0 })).toThrow();
  });
});

describe("audit", () => {
  it("redacts secret-looking keys at any depth and truncates long strings", () => {
    const out = sanitize(
      { query: "x".repeat(300), api_key: "abc", nested: { Authorization: "Bearer zzz", ok: 1 } },
      50,
    ) as Record<string, unknown>;
    expect(out.api_key).toBe("[redacted]");
    expect((out.nested as Record<string, unknown>).Authorization).toBe("[redacted]");
    expect((out.nested as Record<string, unknown>).ok).toBe(1);
    expect(String(out.query)).toHaveLength(50 + "…[truncated]".length);
  });

  it("writes one JSON line per event with a timestamp", () => {
    const sink = memorySink();
    const audit = new AuditLogger(sink, { now: () => new Date("2026-01-01T00:00:00Z") });
    audit.log({ event: "tool_call", client_id: "a", tool: "get_product", args: { sku: "X-1" }, outcome: "ok" });
    expect(sink.lines[0]?.endsWith("\n")).toBe(true);
    expect(sink.events()[0]).toMatchObject({
      ts: "2026-01-01T00:00:00.000Z",
      client_id: "a",
      tool: "get_product",
      args: { sku: "X-1" },
      outcome: "ok",
    });
  });
});

describe("config", () => {
  it("uses safe defaults", () => {
    const c = loadConfig({});
    expect(c.MCP_TRANSPORT).toBe("stdio");
    expect(c.HOST).toBe("127.0.0.1");
    expect(c.RATE_LIMIT_CAPACITY).toBe(30);
  });

  it("rejects invalid values", () => {
    expect(() => loadConfig({ MCP_TRANSPORT: "carrier-pigeon" })).toThrow(/Invalid configuration/);
    expect(() => loadConfig({ PORT: "99999" })).toThrow(/Invalid configuration/);
  });

  it("normalizes allowed hosts written as URLs", () => {
    expect(
      loadConfig({ ALLOWED_HOSTS: "https://My-App.onrender.com/, http://localhost:3000/mcp, example.com:443" })
        .ALLOWED_HOSTS,
    ).toEqual(["my-app.onrender.com", "localhost:3000", "example.com"]);
  });

  it("normalizes hosts in linear time, even for hostile input", () => {
    const hostile = `a${"/".repeat(100_000)}\u2028`;
    const started = performance.now();
    normalizeHost(hostile);
    expect(performance.now() - started).toBeLessThan(50);
    expect(normalizeHost("HTTP://Example.com:80/path")).toBe("example.com");
  });

  it("never echoes key config in error messages", () => {
    const secretish = "my-client:abcdef0123456789-not-a-valid-hash";
    expect(() => parseApiKeys(secretish)).toThrow(/entry #1/);
    try {
      parseApiKeys(secretish);
    } catch (err) {
      expect(String(err)).not.toContain("abcdef");
      expect(String(err)).not.toContain("my-client");
    }
  });

  it("parses allowed hosts", () => {
    expect(loadConfig({ ALLOWED_HOSTS: "localhost:3000, example.com" }).ALLOWED_HOSTS).toEqual([
      "localhost:3000",
      "example.com",
    ]);
  });
});
