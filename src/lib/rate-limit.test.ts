import { describe, expect, it } from 'vitest';
import { createLimiter } from './rate-limit';

describe('createLimiter', () => {
  it('allows up to max requests per window, then blocks with a retry time', () => {
    const l = createLimiter(2, 1000);
    expect(l.check('u', 0).ok).toBe(true);
    expect(l.check('u', 100).ok).toBe(true);
    const blocked = l.check('u', 200);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBe(800);
  });

  it('frees capacity as old requests leave the window, and keys are independent', () => {
    const l = createLimiter(1, 1000);
    expect(l.check('a', 0).ok).toBe(true);
    expect(l.check('b', 0).ok).toBe(true);
    expect(l.check('a', 500).ok).toBe(false);
    expect(l.check('a', 1001).ok).toBe(true);
  });
});
