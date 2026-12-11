export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  allow(key: string, maxHits: number, windowMs: number, now = Date.now()): boolean {
    const cutoff = now - windowMs;
    const list = this.hits.get(key);
    const recent = list ? list.filter((ts) => ts > cutoff) : [];

    if (recent.length >= maxHits) {
      this.hits.set(key, recent);
      return false;
    }

    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }

  prune(maxAgeMs = 120_000, now = Date.now()): void {
    const cutoff = now - maxAgeMs;
    for (const [key, list] of this.hits.entries()) {
      const kept = list.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        this.hits.delete(key);
      } else {
        this.hits.set(key, kept);
      }
    }
  }
}

interface LockoutEntry {
  failures: number;
  firstFailureAt: number;
  lockedUntil: number;
}

export class PasswordLockoutTracker {
  private readonly entries = new Map<string, LockoutEntry>();
  private readonly maxFailures: number;
  private readonly windowMs: number;
  private readonly lockoutMs: number;

  constructor(options?: { maxFailures?: number; windowMs?: number; lockoutMs?: number }) {
    this.maxFailures = options?.maxFailures ?? 5;
    this.windowMs = options?.windowMs ?? 5 * 60_000;
    this.lockoutMs = options?.lockoutMs ?? 30_000;
  }

  getRemainingLockSeconds(key: string, now = Date.now()): number {
    const entry = this.entries.get(key);
    if (!entry || entry.lockedUntil <= now) return 0;
    return Math.ceil((entry.lockedUntil - now) / 1000);
  }

  recordFailure(key: string, now = Date.now()): number {
    const existing = this.entries.get(key);
    if (!existing || now - existing.firstFailureAt > this.windowMs) {
      this.entries.set(key, {
        failures: 1,
        firstFailureAt: now,
        lockedUntil: 0,
      });
      return 0;
    }

    existing.failures += 1;
    if (existing.failures >= this.maxFailures) {
      existing.lockedUntil = now + this.lockoutMs;
      existing.failures = 0;
      existing.firstFailureAt = now;
      return Math.ceil(this.lockoutMs / 1000);
    }

    return 0;
  }

  reset(key: string): void {
    this.entries.delete(key);
  }

  prune(now = Date.now()): void {
    for (const [key, entry] of this.entries.entries()) {
      if (entry.lockedUntil <= now && now - entry.firstFailureAt > this.windowMs) {
        this.entries.delete(key);
      }
    }
  }
}

export function extractIpFromHeaders(
  headers: Record<string, string | string[] | undefined>,
  fallbackIp: string,
): string {
  const cfIp = headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();

  const forwarded = headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  return fallbackIp || 'unknown';
}
