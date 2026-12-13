#!/usr/bin/env node
/**
 * Entry point: runs the server over stdio, the transport desktop clients
 * such as Claude Desktop and Claude Code use for local servers.
 *
 * stdout carries the MCP protocol, so all logging goes to stderr.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadCatalog } from "./catalog.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

async function main(): Promise<void> {
  const catalogPath = process.env.CATALOG_PATH;
  const catalog = catalogPath ? loadCatalog(catalogPath) : loadCatalog();
  const server = createServer(catalog);

  const shutdown = async () => {
    await server.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await server.connect(new StdioServerTransport());
  console.error(`${SERVER_NAME} ${SERVER_VERSION} running on stdio with ${catalog.length} products`);
}

main().catch((err: unknown) => {
  console.error("Fatal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
