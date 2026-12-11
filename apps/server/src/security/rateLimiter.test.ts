import { describe, expect, it } from 'vitest';
import { PasswordLockoutTracker, SlidingWindowLimiter } from './rateLimiter.js';

describe('security rateLimiter', () => {
  it('enforces sliding window limits and recovers after window passes', () => {
    const limiter = new SlidingWindowLimiter();
    const t0 = 1_000_000;

    expect(limiter.allow('ip1:create', 2, 1000, t0)).toBe(true);
    expect(limiter.allow('ip1:create', 2, 1000, t0 + 100)).toBe(true);
    expect(limiter.allow('ip1:create', 2, 1000, t0 + 200)).toBe(false);
    expect(limiter.allow('ip1:create', 2, 1000, t0 + 1200)).toBe(true);
  });

  it('locks out brute-force password attempts and clears on successful auth', () => {
    const tracker = new PasswordLockoutTracker({
      maxFailures: 3,
      windowMs: 60_000,
      lockoutMs: 30_000,
    });
    const t0 = 2_000_000;

    expect(tracker.recordFailure('ip1:NUKI-123456', t0)).toBe(0);
    expect(tracker.recordFailure('ip1:NUKI-123456', t0 + 1000)).toBe(0);
    expect(tracker.recordFailure('ip1:NUKI-123456', t0 + 2000)).toBe(30);
    expect(tracker.getRemainingLockSeconds('ip1:NUKI-123456', t0 + 10_000)).toBe(22);
    expect(tracker.getRemainingLockSeconds('ip1:NUKI-123456', t0 + 35_000)).toBe(0);

    tracker.reset('ip1:NUKI-123456');
    expect(tracker.getRemainingLockSeconds('ip1:NUKI-123456', t0 + 10_000)).toBe(0);
  });
});
