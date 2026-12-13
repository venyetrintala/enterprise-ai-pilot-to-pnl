/**
 * Configuration from environment variables, validated at startup.
 * A bad value stops the server with a clear message instead of running
 * half-configured. See .env.example for every setting.
 */
import { z } from "zod";

const ConfigSchema = z.object({
  MCP_TRANSPORT: z.enum(["stdio", "http"]).default("stdio"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  ALLOWED_HOSTS: z
    .string()
    .optional()
    .transform((s) => (s ? s.split(",").map((h) => h.trim()).filter(Boolean) : undefined)),
  MCP_API_KEYS: z.string().optional(),
  CATALOG_PATH: z.string().optional(),
  AUDIT_LOG_PATH: z.string().optional(),
  RATE_LIMIT_CAPACITY: z.coerce.number().int().min(1).max(10_000).default(30),
  RATE_LIMIT_PER_SECOND: z.coerce.number().positive().max(1_000).default(1),
});

export type Config = z.infer<typeof ConfigSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = ConfigSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
