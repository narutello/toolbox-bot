import { settings } from '../config/settings.js';
import { logger } from '../utils/logger.js';

/**
 * In-memory Token Bucket rate limiter.
 * Note: Per-instance only. Multi-instance deployments need shared store.
 */

class TokenBucket {
  constructor(capacity, refillRatePerSec) {
    this.capacity = capacity;
    this.tokens = capacity;
    this.refillRate = refillRatePerSec;
    this.lastRefill = Date.now();
  }

  refill() {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillRate);
    this.lastRefill = now;
  }

  take(count = 1) {
    this.refill();
    if (this.tokens >= count) {
      this.tokens -= count;
      return true;
    }
    return false;
  }
}

const userBuckets = new Map(); // key -> { general, light, expensive, concurrent, lastAccess }
const concurrentOps = new Map(); // userId -> count

// Cleanup interval
setInterval(() => {
  const now = Date.now();
  const maxAge = 10 * 60 * 1000; // 10 min
  for (const [key, bucket] of userBuckets) {
    if (now - bucket.lastAccess > maxAge) {
      userBuckets.delete(key);
    }
  }
}, 60_000).unref();

function getBuckets(userId) {
  let entry = userBuckets.get(userId);
  if (!entry) {
    entry = {
      general: new TokenBucket(settings.rateLimits.general, settings.rateLimits.general / 60),
      light: new TokenBucket(settings.rateLimits.light, settings.rateLimits.light / 60),
      expensive: new TokenBucket(settings.rateLimits.expensive, settings.rateLimits.expensive / 60),
      lastAccess: Date.now(),
    };
    userBuckets.set(userId, entry);
  }
  entry.lastAccess = Date.now();
  return entry;
}

export function checkRateLimit(userId, type = 'general') {
  const buckets = getBuckets(userId);
  const bucket = buckets[type] || buckets.general;
  return bucket.take(1);
}

export function acquireConcurrent(userId) {
  const current = concurrentOps.get(userId) || 0;
  if (current >= settings.rateLimits.concurrent) {
    return false;
  }
  concurrentOps.set(userId, current + 1);
  return true;
}

export function releaseConcurrent(userId) {
  const current = concurrentOps.get(userId) || 0;
  if (current <= 1) {
    concurrentOps.delete(userId);
  } else {
    concurrentOps.set(userId, current - 1);
  }
}

export default { checkRateLimit, acquireConcurrent, releaseConcurrent };
