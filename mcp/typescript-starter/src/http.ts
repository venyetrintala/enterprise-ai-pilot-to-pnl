/**
 * Remote mode: MCP over Streamable HTTP, with API-key authentication.
 *
 * Request flow: POST /mcp → authenticate → size-limited body → a fresh
 * stateless MCP server for this request → tool guard (rate limit + audit).
 *
 * Stateless means no session is kept between requests, so the server can
 * run behind a load balancer with several replicas. Rate-limit state is
 * per process; use a shared store (for example Redis) when you scale out.
 */
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { AuditLogger } from "./audit.js";
import { type ApiKeyEntry, authenticate } from "./auth.js";
import type { Product } from "./catalog.js";
import { normalizeHost } from "./config.js";
import { TokenBucketLimiter } from "./rateLimit.js";
import { createServer } from "./server.js";

export const MAX_BODY_BYTES = 1_000_000;

export interface HttpOptions {
  catalog: Product[];
  apiKeys: ApiKeyEntry[];
  audit?: AuditLogger;
  limiter?: TokenBucketLimiter;
  /** Host headers to accept, e.g. ["localhost:3000"]. Guards against DNS rebinding. */
  allowedHosts?: string[];
  /**
   * Caps failed authentication per remote address, so bad requests can't
   * flood the audit log or tie up the server. Valid keys are never affected.
   * Behind a load balancer every request shares one address, which makes
   * this a global cap on failures: the safe outcome.
   */
  authFailureLimiter?: TokenBucketLimiter;
}

/** Default: bursts of 20 failures, then one every 2 seconds per address. */
export function defaultAuthFailureLimiter(): TokenBucketLimiter {
  return new TokenBucketLimiter({ capacity: 20, refillPerSecond: 0.5 });
}

function sendJsonRpcError(res: ServerResponse, status: number, message: string, headers = {}): void {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }));
}

class BodyTooLargeError extends Error {}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new BodyTooLargeError();
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function createHttpApp(options: HttpOptions): Server {
  if (options.apiKeys.length === 0) {
    // Fail closed: never serve remote requests without authentication.
    throw new Error("HTTP mode requires at least one API key in MCP_API_KEYS");
  }

  const failures = options.authFailureLimiter ?? defaultAuthFailureLimiter();

  return createHttpServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (url.pathname === "/healthz" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" }).end('{"status":"ok"}');
      return;
    }
    if (url.pathname !== "/mcp") {
      sendJsonRpcError(res, 404, "Not found");
      return;
    }
    const host = normalizeHost(req.headers.host ?? "");
    if (options.allowedHosts && !options.allowedHosts.map(normalizeHost).includes(host)) {
      options.audit?.log({
        event: "auth",
        client_id: "anonymous",
        outcome: "auth_denied",
        detail: `host not allowed: ${host.slice(0, 100)} (check ALLOWED_HOSTS)`,
      });
      sendJsonRpcError(res, 403, "Host not allowed");
      return;
    }

    const clientId = authenticate(req.headers.authorization, options.apiKeys);
    if (!clientId) {
      const throttle = failures.take(req.socket.remoteAddress ?? "unknown");
      if (!throttle.allowed) {
        // Too many failures: refuse cheaply and skip the audit line.
        sendJsonRpcError(res, 429, "Too many failed authentication attempts", {
          "Retry-After": String(throttle.retryAfterSeconds),
        });
        return;
      }
      options.audit?.log({
        event: "auth",
        client_id: "anonymous",
        outcome: "auth_denied",
        detail: req.headers.authorization ? "invalid key" : "missing key",
      });
      sendJsonRpcError(res, 401, "Unauthorized", { "WWW-Authenticate": 'Bearer realm="mcp"' });
      return;
    }

    if (req.method !== "POST") {
      // Stateless server: no server-initiated streams (GET) or sessions to end (DELETE).
      sendJsonRpcError(res, 405, "Method not allowed", { Allow: "POST" });
      return;
    }

    let body: unknown;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      if (err instanceof BodyTooLargeError) sendJsonRpcError(res, 413, "Request body too large");
      else sendJsonRpcError(res, 400, "Invalid JSON");
      return;
    }

    const server = createServer(options.catalog, { audit: options.audit, limiter: options.limiter });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });

    try {
      await server.connect(transport);
      const auth: AuthInfo = { token: "[redacted]", clientId, scopes: [] };
      await transport.handleRequest(Object.assign(req, { auth }), res, body);
    } catch (err) {
      options.audit?.log({
        event: "tool_call",
        client_id: clientId,
        outcome: "error",
        detail: err instanceof Error ? err.message : String(err),
      });
      if (!res.headersSent) sendJsonRpcError(res, 500, "Internal error");
    }
  });
}
