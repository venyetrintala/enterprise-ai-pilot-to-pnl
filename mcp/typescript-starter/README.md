# typescript-starter

**Purpose:** an MCP server you can copy and point at your own data, with the
parts enterprise security and platform teams ask about first:
authentication, audit logging, rate limits and validated inputs.

**When to use it:** you want an AI assistant (Claude, or any MCP client) to
look things up in an internal system, and you need a starting point that
will survive a security review.

## Quick start

Requires Node.js 20+ and pnpm (`npm install -g pnpm`).

```bash
cd mcp/typescript-starter
pnpm install
pnpm test        # 53 tests: unit, security and end-to-end MCP calls
pnpm build
```

Try it in the MCP Inspector, a browser UI for calling tools by hand:

```bash
pnpm inspect
```

## Two ways to run it

| Mode | For | Authentication | Start with |
| --- | --- | --- | --- |
| **stdio** (default) | Local clients: Claude Desktop, Claude Code | None needed: the user's own machine is the trust boundary | `pnpm start` |
| **http** | Remote clients and shared deployments | API key per client, required | `pnpm start:http` (or `MCP_TRANSPORT=http`) |

Both modes apply rate limits and write the audit log.

### Local: connect to Claude Code

```bash
claude mcp add catalog -- node /absolute/path/to/mcp/typescript-starter/dist/index.js
```

### Local: connect to Claude Desktop

Add this to `claude_desktop_config.json`, then restart Claude Desktop:

```json
{
  "mcpServers": {
    "catalog": {
      "command": "node",
      "args": ["/absolute/path/to/mcp/typescript-starter/dist/index.js"]
    }
  }
}
```

Then ask: *"Find wireless products for calls under $250 that are in stock."*

### Remote: run over HTTP

1. Create a key for each client. The key is shown once; only its hash is stored.

   ```bash
   pnpm generate-key sales-assistant
   ```

2. Configure and start the server:

   ```bash
   export MCP_API_KEYS="sales-assistant:<hash from step 1>"
   export ALLOWED_HOSTS="localhost:3000"
   pnpm build && pnpm start:http
   ```

3. Clients send `Authorization: Bearer <key>` to `http://localhost:3000/mcp`.

The server refuses to start in HTTP mode without at least one key. Every
setting is listed in [`.env.example`](.env.example).

### Remote: run in a container

```bash
docker build -t enterprise-mcp-starter .
docker run -p 3000:3000 -e MCP_API_KEYS="sales-assistant:<hash>" enterprise-mcp-starter
```

The image runs as a non-root user and has a health check on `/healthz`.

### Troubleshooting

| Response | Cause | Fix |
| --- | --- | --- |
| 403 "Host not allowed" | `ALLOWED_HOSTS` doesn't match the address clients use | Set it to the bare hostname, e.g. `my-app.onrender.com`. The audit log shows the host that was rejected. |
| 401 "Unauthorized" | Missing key, or key doesn't match `MCP_API_KEYS` | Send `Authorization: Bearer <key>`; check the config entry has no spaces |
| 429 "Too many failed authentication attempts" | Repeated requests with a missing or wrong key | Fix the key; the block lifts within a minute |
| Timeout on first call | Free hosting tiers sleep when idle | Retry after a minute, or use an always-on instance |

## Tools

| Tool | What it does | Inputs |
| --- | --- | --- |
| `search_products` | Keyword search with filters, best matches first | `query`, `category`, `max_price_usd`, `in_stock_only`, `limit` (1–25, default 10) |
| `get_product` | Full details for one product | `sku` |
| `list_categories` | Valid category names | none |

The sample data is a fictional catalog of 12 office products in
[`data/catalog.json`](data/catalog.json).

## Security controls

| Control | How it works | Code |
| --- | --- | --- |
| Authentication | API key per client in HTTP mode, stored as a SHA-256 hash and compared in constant time. Fails closed with no keys. | [`src/auth.ts`](src/auth.ts) |
| Audit log | One JSON line per tool call and per denied request: time, client, tool, inputs, outcome, duration. Secret-looking fields are redacted and long values truncated. Keys never reach the log. | [`src/audit.ts`](src/audit.ts) |
| Rate limits | Token bucket per client (default: bursts of 30, then 1 call a second). Over the limit, the call returns a retry hint. | [`src/rateLimit.ts`](src/rateLimit.ts) |
| Input validation | Every input has a type, length or range limit, checked before your code runs. | [`src/server.ts`](src/server.ts) |
| Safe errors | Internal errors go to the audit log in full; the client sees a generic message, so hostnames and stack traces don't leak. | [`src/server.ts`](src/server.ts) |
| Failed-auth throttling | Repeated bad or missing keys from one address get 429 after a burst of 20, and stop being written to the audit log, so they can't flood it. Valid keys are never throttled. | [`src/http.ts`](src/http.ts) |
| Request limits | 1 MB body limit, POST only, unknown paths return 404. | [`src/http.ts`](src/http.ts) |
| DNS rebinding protection | Only `ALLOWED_HOSTS` are served. Binds to 127.0.0.1 by default. | [`src/http.ts`](src/http.ts) |
| Read-only tools | Annotated as read-only and non-destructive, so clients can approve them with less friction. | [`src/server.ts`](src/server.ts) |

A sample audit record:

```json
{"ts":"2026-01-08T15:04:05.120Z","event":"tool_call","client_id":"sales-assistant","tool":"search_products","args":{"query":"security key","in_stock_only":false,"limit":10},"outcome":"ok","duration_ms":1}
```

## Adapt it to your data

1. Replace [`src/catalog.ts`](src/catalog.ts) with a client for your system, keeping functions that take validated input and return plain data.
2. Update the schemas and tool descriptions in [`src/server.ts`](src/server.ts). Descriptions are written for the model: say what the tool does and when to use it.
3. Wrap every new tool handler in `guard(...)` so it gets rate limiting, audit logging and safe errors.
4. Update the tests, then run `pnpm test`.

## Files

| File | What it is |
| --- | --- |
| `src/index.ts` | Entry point: stdio or HTTP, from configuration |
| `src/server.ts` | Tools, schemas, annotations and the guard |
| `src/http.ts` | HTTP transport with authentication and request limits |
| `src/auth.ts`, `src/audit.ts`, `src/rateLimit.ts` | The security controls above |
| `src/config.ts` | Environment settings, validated at startup |
| `src/catalog.ts` | Sample data layer: load, validate, search |
| `scripts/generate-key.ts` | Creates a client key and its hashed config entry |
| `Dockerfile` | Container for HTTP mode, non-root, with a health check |
| `test/` | Unit, security and end-to-end MCP tests |

## Before production

This is a starter, not a hardened product. Before real deployments:

- **Use your identity provider.** Replace API keys with OAuth through your IdP; keep the same client-id plumbing into rate limits and audit logs.
- **Terminate TLS** at a load balancer or gateway; never send keys over plain HTTP outside localhost.
- **Share rate-limit state** (for example in Redis) if you run more than one replica.
- **Ship the audit log** to your SIEM and set a retention policy. It contains tool inputs, which may include user queries.
- **Add per-tool authorization** if different clients should see different tools or data.
- Calls rejected by input validation are answered by the MCP SDK before the guard runs, so they aren't in the audit log.
