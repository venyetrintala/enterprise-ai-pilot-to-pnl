/**
 * Create an API key for one client.
 *
 *   pnpm generate-key sales-assistant
 *
 * Prints the key once (give it to the client; store it in their secret
 * manager) and the hashed entry to add to MCP_API_KEYS. The server never
 * stores the key itself.
 */
import { randomBytes } from "node:crypto";
import { hashKey } from "../src/auth.js";

const clientId = process.argv[2];
if (!clientId || !/^[A-Za-z0-9._-]{1,64}$/.test(clientId)) {
  console.error("Usage: pnpm generate-key <client-id>   (letters, digits, . _ -; up to 64 characters)");
  process.exit(1);
}

const key = `mcp_${randomBytes(32).toString("base64url")}`;
console.log(`Client id:     ${clientId}`);
console.log(`API key:       ${key}`);
console.log(`Config entry:  ${clientId}:${hashKey(key)}`);
console.log("\nShare the API key with the client once. Add the config entry to MCP_API_KEYS (comma-separated).");
