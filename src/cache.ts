interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  createdAt: number;
}

interface CacheConfig {
  maxSize?: number;
  defaultTTL?: number; // milliseconds
}

export class Cache<T = any> {
  private store: Map<string, CacheEntry<T>> = new Map();
  private readonly maxSize: number;
  private readonly defaultTTL: number;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(config: CacheConfig = {}) {
    this.maxSize = config.maxSize || 1000;
    this.defaultTTL = config.defaultTTL || 60 * 60 * 1000; // 1 hour default

    if (this.maxSize <= 0) {
      throw new Error('maxSize must be greater than 0');
    }
    if (this.defaultTTL <= 0) {
      throw new Error('defaultTTL must be greater than 0');
    }

    this.startCleanupInterval();
  }

  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, Math.min(this.defaultTTL / 2, 60000)); // Cleanup every 30 seconds or half TTL
    this.cleanupInterval.unref();
  }

  private cleanup(): void {
    const now = Date.now();
    const keysToDelete: string[] = [];

    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => this.store.delete(key));
  }

  private evictOldest(): void {
    if (this.store.size >= this.maxSize) {
      let oldestKey: string | null = null;
      let oldestTime = Infinity;

      for (const [key, entry] of this.store.entries()) {
        if (entry.createdAt < oldestTime) {
          oldestTime = entry.createdAt;
          oldestKey = key;
        }
      }

      if (oldestKey) {
        this.store.delete(oldestKey);
      }
    }
  }

  set(key: string, value: T, ttl: number = this.defaultTTL): void {
    if (!key || typeof key !== 'string') {
      throw new Error('key must be a non-empty string');
    }
    if (ttl <= 0) {
      throw new Error('ttl must be greater than 0');
    }

    this.evictOldest();

    const now = Date.now();
    this.store.set(key, {
      value,
      expiresAt: now + ttl,
      createdAt: now,
    });
  }

  get(key: string): T | null {
    if (!key || typeof key !== 'string') {
      return null;
    }

    const entry = this.store.get(key);

    if (!entry) {
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }

    return entry.value;
  }

  has(key: string): boolean {
    return this.get(key) !== null;
  }

  delete(key: string): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  size(): number {
    return this.store.size;
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.store.clear();
  }
}
