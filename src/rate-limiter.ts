import { EventEmitter } from 'events';

interface RateLimiterConfig {
  maxRequests: number;
  windowMs: number;
  keyGenerator?: (context: any) => string;
}

interface TokenBucket {
  tokens: number;
  lastRefillTime: number;
}

export class RateLimiter extends EventEmitter {
  private buckets: Map<string, TokenBucket> = new Map();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly keyGenerator: (context: any) => string;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(config: RateLimiterConfig) {
    super();
    
    if (!Number.isInteger(config.maxRequests) || config.maxRequests <= 0) {
      throw new Error('maxRequests must be a positive integer');
    }
    if (!Number.isInteger(config.windowMs) || config.windowMs <= 0) {
      throw new Error('windowMs must be a positive integer');
    }

    this.maxRequests = config.maxRequests;
    this.windowMs = config.windowMs;
    this.keyGenerator = config.keyGenerator || (() => 'default');

    this.startCleanupInterval();
  }

  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, this.windowMs);
    this.cleanupInterval.unref();
  }

  private cleanup(): void {
    const now = Date.now();
    const keysToDelete: string[] = [];

    for (const [key, bucket] of this.buckets.entries()) {
      if (now - bucket.lastRefillTime > this.windowMs * 2) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => this.buckets.delete(key));
  }

  isAllowed(context: any): boolean {
    const key = this.keyGenerator(context);
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket) {
      bucket = {
        tokens: this.maxRequests,
        lastRefillTime: now,
      };
      this.buckets.set(key, bucket);
    }

    // Refill tokens based on elapsed time
    const timePassed = now - bucket.lastRefillTime;
    const tokensToAdd = (timePassed / this.windowMs) * this.maxRequests;
    bucket.tokens = Math.min(this.maxRequests, bucket.tokens + tokensToAdd);
    bucket.lastRefillTime = now;

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return true;
    }

    return false;
  }

  getRemainingRequests(context: any): number {
    const key = this.keyGenerator(context);
    const bucket = this.buckets.get(key);
    return bucket ? Math.floor(bucket.tokens) : this.maxRequests;
  }

  reset(context?: any): void {
    if (context) {
      const key = this.keyGenerator(context);
      this.buckets.delete(key);
    } else {
      this.buckets.clear();
    }
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.buckets.clear();
    this.removeAllListeners();
  }
}
