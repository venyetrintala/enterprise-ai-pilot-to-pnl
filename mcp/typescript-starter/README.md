# typescript-starter

**Purpose:** a small, well-tested MCP server you can copy and point at your
own data, built the way enterprise teams need it: validated inputs,
structured outputs and read-only tools that clients can trust.

**When to use it:** you want an AI assistant (Claude, or any MCP client) to
look things up in an internal system, and you need a starting point that
security and platform teams will take seriously.

**Status:** v0.1 has the core server and sample tools. Authentication,
audit logging and rate limits arrive in the next release.

## Quick start

Requires Node.js 20+ and pnpm (`npm install -g pnpm`).

```bash
cd mcp/typescript-starter
pnpm install
pnpm test        # 22 tests, including end-to-end MCP calls
pnpm build
```

Try it in the MCP Inspector, a browser UI for calling tools by hand:

```bash
pnpm inspect
```

### Connect it to Claude Code

```bash
claude mcp add catalog -- node /absolute/path/to/mcp/typescript-starter/dist/index.js
```

### Connect it to Claude Desktop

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

## Tools

| Tool | What it does | Inputs |
| --- | --- | --- |
| `search_products` | Keyword search with filters, best matches first | `query`, `category`, `max_price_usd`, `in_stock_only`, `limit` (1–25, default 10) |
| `get_product` | Full details for one product | `sku` |
| `list_categories` | Valid category names | none |

The sample data is a fictional catalog of 12 office products in
[`data/catalog.json`](data/catalog.json).

## Patterns worth keeping

- **Validate every input, with limits.** Lengths, ranges and formats are checked before your code runs; bad input gets a clear error, not a stack trace.
- **Return structured content and text.** Each tool declares an output schema and returns typed data plus a short summary, so it works with any client.
- **Mark read-only tools as read-only.** Annotations tell clients these tools change nothing, so they can be approved with less friction.
- **Treat "not found" as a normal result.** Errors the model can recover from come back as tool results with a hint, not as exceptions.
- **Keep the data layer separate.** [`src/catalog.ts`](src/catalog.ts) is plain functions; [`src/server.ts`](src/server.ts) is a thin MCP layer over them. Swap the data layer for your own API without touching the protocol code.
- **Log to stderr only.** On stdio, stdout carries the protocol; one stray `console.log` breaks the connection.
- **Test through a real client.** [`test/server.test.ts`](test/server.test.ts) connects an MCP client in memory and calls the tools end to end.

## Adapt it to your data

1. Replace [`src/catalog.ts`](src/catalog.ts) with a client for your system, keeping functions that take validated input and return plain data.
2. Update the schemas and tool descriptions in [`src/server.ts`](src/server.ts). Descriptions are written for the model: say what the tool does and when to use it.
3. Point `CATALOG_PATH` at a different JSON file to test with other data without code changes.
4. Update the tests, then run `pnpm test`.

## Files

| File | What it is |
| --- | --- |
| `src/index.ts` | Entry point: runs the server over stdio |
| `src/server.ts` | Tool definitions, schemas and annotations |
| `src/catalog.ts` | Sample data layer: load, validate, search |
| `data/catalog.json` | Fictional sample catalog |
| `test/` | Unit tests and end-to-end MCP tests |

## Limits

- Runs locally over stdio. A remote HTTP transport with authentication comes in a later release.
- No authentication, audit logging or rate limiting yet; don't expose it beyond your own machine.
- Search is simple keyword matching, which is fine for a starter but not for large catalogs.
