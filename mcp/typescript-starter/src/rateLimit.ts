/**
 * Per-client rate limiting with a token bucket.
 *
 * Each client gets a bucket of `capacity` tokens that refills at
 * `refillPerSecond`. A call spends one token; an empty bucket means the
 * call is refused with a retry hint. This allows short bursts while
 * capping sustained load, which protects both the server and whatever
 * system of record sits behind it.
 */

export interface RateLimitOptions {
  capacity: number;
  refillPerSecond: number;
  /** Milliseconds since epoch. Injectable for tests. */
  now?: () => number;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  tokens: number;
  updatedAt: number;
}

const MAX_CLIENTS = 10_000;

export class TokenBucketLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly now: () => number;

  constructor(private readonly options: RateLimitOptions) {
    if (!(options.capacity >= 1)) throw new Error("capacity must be at least 1");
    if (!(options.refillPerSecond > 0)) throw new Error("refillPerSecond must be positive");
    this.now = options.now ?? (() => Date.now());
  }

  take(clientId: string): RateLimitDecision {
    const now = this.now();
    const { capacity, refillPerSecond } = this.options;
    const bucket = this.buckets.get(clientId) ?? { tokens: capacity, updatedAt: now };

    const elapsedSeconds = Math.max(0, now - bucket.updatedAt) / 1000;
    bucket.tokens = Math.min(capacity, bucket.tokens + elapsedSeconds * refillPerSecond);
    bucket.updatedAt = now;

    // Re-insert so the Map keeps most recently used clients last.
    this.buckets.delete(clientId);
    this.buckets.set(clientId, bucket);
    this.evictOldest();

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return { allowed: true, remaining: Math.floor(bucket.tokens), retryAfterSeconds: 0 };
    }
    const retryAfterSeconds = Math.ceil((1 - bucket.tokens) / refillPerSecond);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  /** Bound memory if many distinct clients appear. */
  private evictOldest(): void {
    while (this.buckets.size > MAX_CLIENTS) {
      const oldest = this.buckets.keys().next().value;
      if (oldest === undefined) break;
      this.buckets.delete(oldest);
    }
  }
}
