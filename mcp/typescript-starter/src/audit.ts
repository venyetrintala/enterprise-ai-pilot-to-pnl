/**
 * Audit logging: one JSON line per tool call or access decision.
 *
 * Answers the questions security teams ask first: who called what, with
 * which inputs, when, and what happened. Secrets are redacted and long
 * strings truncated before anything is written.
 */
import { createWriteStream } from "node:fs";

export type AuditOutcome = "ok" | "error" | "rate_limited" | "auth_denied";

export interface AuditEvent {
  event: "tool_call" | "auth";
  client_id: string;
  outcome: AuditOutcome;
  tool?: string;
  args?: unknown;
  duration_ms?: number;
  detail?: string;
}

export interface AuditSink {
  write(line: string): void;
}

export interface AuditOptions {
  now?: () => Date;
  maxStringLength?: number;
}

const SECRET_KEY = /(token|secret|password|passwd|api[-_]?key|authorization|cookie|credential)/i;
const MAX_DEPTH = 5;

/** Copy a value with secret-looking keys redacted and long strings cut. */
export function sanitize(value: unknown, maxStringLength = 200, depth = 0): unknown {
  if (typeof value === "string") {
    return value.length > maxStringLength ? `${value.slice(0, maxStringLength)}…[truncated]` : value;
  }
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[depth limit]";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => sanitize(v, maxStringLength, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    out[key] = SECRET_KEY.test(key) ? "[redacted]" : sanitize(v, maxStringLength, depth + 1);
  }
  return out;
}

export class AuditLogger {
  private readonly now: () => Date;
  private readonly maxStringLength: number;

  constructor(
    private readonly sink: AuditSink,
    options: AuditOptions = {},
  ) {
    this.now = options.now ?? (() => new Date());
    this.maxStringLength = options.maxStringLength ?? 200;
  }

  log(event: AuditEvent): void {
    const record = {
      ts: this.now().toISOString(),
      ...event,
      ...(event.args === undefined ? {} : { args: sanitize(event.args, this.maxStringLength) }),
    };
    this.sink.write(`${JSON.stringify(record)}\n`);
  }
}

/** Append to a file. Use a path your log shipper collects. */
export function fileSink(path: string): AuditSink {
  const stream = createWriteStream(path, { flags: "a", mode: 0o600 });
  return { write: (line) => void stream.write(line) };
}

/** Write to stderr. Safe with stdio transport, where stdout carries the protocol. */
export const stderrSink: AuditSink = { write: (line) => void process.stderr.write(line) };

/** Keep lines in memory. Useful for tests. */
export function memorySink(): AuditSink & { lines: string[]; events: () => Record<string, unknown>[] } {
  const lines: string[] = [];
  return {
    lines,
    write: (line) => void lines.push(line),
    events: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>),
  };
}
