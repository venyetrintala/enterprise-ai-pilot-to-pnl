/**
 * API-key authentication for the HTTP transport.
 *
 * Keys are configured as SHA-256 hashes, never in plain text:
 *
 *   MCP_API_KEYS="sales-assistant:<sha256 hex>,support-bot:<sha256 hex>"
 *
 * Generate a key and its config entry with `pnpm generate-key <client-id>`.
 * Each key maps to a client id, which flows into rate limits and the audit
 * log. For production, put this behind your identity provider (OAuth) and
 * keep the same client-id plumbing.
 */
import { createHash, timingSafeEqual } from "node:crypto";

export interface ApiKeyEntry {
  clientId: string;
  hash: Buffer;
}

const CLIENT_ID = /^[A-Za-z0-9._-]{1,64}$/;
const SHA256_HEX = /^[a-f0-9]{64}$/i;

export function hashKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** Parse "client:hash,client:hash". Throws on anything malformed, so a typo fails at startup. */
export function parseApiKeys(config: string | undefined): ApiKeyEntry[] {
  const entries = (config ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((pair, index) => {
      const sep = pair.lastIndexOf(":");
      const clientId = pair.slice(0, sep);
      const hash = pair.slice(sep + 1);
      if (sep <= 0 || !CLIENT_ID.test(clientId) || !SHA256_HEX.test(hash)) {
        // Report the position only, never the entry itself.
        throw new Error(`Invalid MCP_API_KEYS entry #${index + 1}: expected client-id:sha256-hex`);
      }
      return { clientId, hash: Buffer.from(hash, "hex") };
    });
  const ids = new Set<string>();
  for (const e of entries) {
    if (ids.has(e.clientId)) throw new Error("Duplicate client id in MCP_API_KEYS");
    ids.add(e.clientId);
  }
  return entries;
}

/**
 * Return the client id for a valid "Bearer <key>" header, or null.
 * Compares hashes in constant time and checks every entry, so response
 * timing doesn't reveal which keys exist.
 */
export function authenticate(authorization: string | undefined, keys: ApiKeyEntry[]): string | null {
  const match = /^Bearer\s+(\S{16,512})$/i.exec(authorization ?? "");
  if (!match?.[1]) return null;
  const presented = Buffer.from(hashKey(match[1]), "hex");
  let found: string | null = null;
  for (const entry of keys) {
    if (timingSafeEqual(presented, entry.hash) && found === null) found = entry.clientId;
  }
  return found;
}
