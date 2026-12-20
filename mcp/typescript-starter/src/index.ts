#!/usr/bin/env node
/**
 * Entry point.
 *
 * - stdio (default): for local clients such as Claude Desktop and Claude Code.
 *   The user's own machine is the trust boundary, so there is no API key.
 * - http: for remote clients. Requires API keys; refuses to start without them.
 *   Choose it with MCP_TRANSPORT=http or the --http flag (works on every OS).
 *
 * Both modes apply rate limits and write an audit log. In stdio mode,
 * stdout carries the protocol, so all logging goes to stderr or a file.
 */
import type { AddressInfo } from "node:net";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AuditLogger, fileSink, stderrSink } from "./audit.js";
import { parseApiKeys } from "./auth.js";
import { loadCatalog } from "./catalog.js";
import { loadConfig } from "./config.js";
import { createHttpApp } from "./http.js";
import { TokenBucketLimiter } from "./rateLimit.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

async function main(): Promise<void> {
  const config = loadConfig({
    ...process.env,
    ...(process.argv.includes("--http") ? { MCP_TRANSPORT: "http" } : {}),
  });
  const catalog = config.CATALOG_PATH ? loadCatalog(config.CATALOG_PATH) : loadCatalog();
  const audit = new AuditLogger(config.AUDIT_LOG_PATH ? fileSink(config.AUDIT_LOG_PATH) : stderrSink);
  const limiter = new TokenBucketLimiter({
    capacity: config.RATE_LIMIT_CAPACITY,
    refillPerSecond: config.RATE_LIMIT_PER_SECOND,
  });
  const banner = `${SERVER_NAME} ${SERVER_VERSION} with ${catalog.length} products`;

  if (config.MCP_TRANSPORT === "http") {
    const apiKeys = parseApiKeys(config.MCP_API_KEYS);
    const app = createHttpApp({ catalog, apiKeys, audit, limiter, allowedHosts: config.ALLOWED_HOSTS });
    app.listen(config.PORT, config.HOST, () => {
      // Report the address the socket actually bound to, never configuration values.
      const { address, port } = app.address() as AddressInfo;
      console.error(`${banner} listening on http://${address}:${port}/mcp with API-key authentication`);
    });
    const shutdown = () => app.close(() => process.exit(0));
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    return;
  }

  const server = createServer(catalog, { audit, limiter, defaultClientId: "local" });
  const shutdown = async () => {
    await server.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  await server.connect(new StdioServerTransport());
  console.error(`${banner} running on stdio`);
}

main().catch((err: unknown) => {
  console.error("Fatal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
