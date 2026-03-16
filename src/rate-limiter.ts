import { EventEmitter } from 'events';

export interface RateLimiterConfig {
  capacity: number;
  refillRate: number; // tokens per second
  jitterFactor?: number; // 0-1, default 0.1
}

export class RateLimiter extends EventEmitter {
  private tokens: number;
  private lastRefillTime: number;
  private readonly capacity: number;
  private readonly refillRate: number;
  private readonly jitterFactor: number;
  private waitQueue: Array<() => void> = [];
  private processing = false;

  constructor(config: RateLimiterConfig) {
    super();
    
    if (config.capacity <= 0) {
      throw new Error('Capacity must be positive');
    }
    if (config.refillRate <= 0) {
      throw new Error('Refill rate must be positive');
    }

    this.capacity = config.capacity;
    this.refillRate = config.refillRate;
    this.jitterFactor = config.jitterFactor ?? 0.1;
    this.tokens = config.capacity;
    this.lastRefillTime = Date.now();
  }

  async acquire(tokens: number = 1): Promise<void> {
    if (tokens <= 0) {
      throw new Error('Tokens to acquire must be positive');
    }
    if (tokens > this.capacity) {
      throw new Error(`Cannot acquire ${tokens} tokens, capacity is ${this.capacity}`);
    }

    return new Promise<void>((resolve) => {
      this.waitQueue.push(() => {
        this.tokens -= tokens;
        resolve();
      });
      this.processQueue();
    });
  }

  private processQueue(): void {
    if (this.processing || this.waitQueue.length === 0) {
      return;
    }

    this.processing = true;

    const tryProcess = () => {
      this.refill();

      while (this.waitQueue.length > 0 && this.tokens >= 1) {
        const resolve = this.waitQueue.shift();
        resolve?.();
      }

      if (this.waitQueue.length > 0) {
        const nextRefillTime = this.getNextRefillDelay();
        setTimeout(tryProcess, nextRefillTime);
      } else {
        this.processing = false;
      }
    };

    tryProcess();
  }

  private getNextRefillDelay(): number {
    const baseDelay = (1 / this.refillRate) * 1000;
    const jitter = baseDelay * this.jitterFactor * (Math.random() - 0.5) * 2;
    return Math.max(1, baseDelay + jitter);
  }

  private refill(): void {
    const now = Date.now();
    const timePassed = (now - this.lastRefillTime) / 1000;
    const tokensToAdd = timePassed * this.refillRate;
    this.tokens = Math.min(this.capacity, this.tokens + tokensToAdd);
    this.lastRefillTime = now;
  }

  getAvailableTokens(): number {
    this.refill();
    return this.tokens;
  }
}
