export interface CacheConfig {
  ttl: number; // milliseconds
  maxSize?: number; // max entries, default unlimited
  onEvict?: (key: unknown, value: unknown) => void;
}

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
  timerId: NodeJS.Timeout;
  accessCount: number;
  lastAccessTime: number;
}

export class Cache<K, V> {
  private store: Map<K, CacheEntry<V>> = new Map();
  private readonly ttl: number;
  private readonly maxSize: number | null;
  private readonly onEvict?: (key: K, value: V) => void;

  constructor(config: CacheConfig | number) {
    // Support legacy constructor: new Cache(ttl)
    if (typeof config === 'number') {
      this.ttl = config;
      this.maxSize = null;
    } else {
      if (config.ttl <= 0) {
        throw new Error('TTL must be positive');
      }
      this.ttl = config.ttl;
      this.maxSize = config.maxSize ?? null;
      this.onEvict = config.onEvict as (key: K, value: V) => void;
    }
  }

  set(key: K, value: V): void {
    // Clear existing entry's timer
    const existing = this.store.get(key);
    if (existing) {
      clearTimeout(existing.timerId);
    }

    // Evict LRU if at capacity
    if (this.maxSize && this.store.size >= this.maxSize && !this.store.has(key)) {
      this.evictLRU();
    }

    const timerId = setTimeout(() => {
      this.store.delete(key);
      this.onEvict?.(key, value);
    }, this.ttl);

    this.store.set(key, {
      value,
      expiresAt: Date.now() + this.ttl,
      timerId,
      accessCount: 0,
      lastAccessTime: Date.now(),
    });
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      return undefined;
    }

    // Check expiration (defensive)
    if (Date.now() > entry.expiresAt) {
      clearTimeout(entry.timerId);
      this.store.delete(key);
      return undefined;
    }

    // Update access metadata
    entry.accessCount++;
    entry.lastAccessTime = Date.now();

    return entry.value;
  }

  has(key: K): boolean {
    const entry = this.store.get(key);
    if (!entry) {
      return false;
    }

    if (Date.now() > entry.expiresAt) {
      clearTimeout(entry.timerId);
      this.store.delete(key);
      return false;
    }

    return true;
  }

  delete(key: K): boolean {
    const entry = this.store.get(key);
    if (entry) {
      clearTimeout(entry.timerId);
      this.store.delete(key);
      return true;
    }
    return false;
  }

  clear(): void {
    for (const entry of this.store.values()) {
      clearTimeout(entry.timerId);
    }
    this.store.clear();
  }

  size(): number {
    return this.store.size;
  }

  private evictLRU(): void {
    let lruKey: K | null = null;
    let lruTime = Infinity;

    for (const [key, entry] of this.store.entries()) {
      if (entry.lastAccessTime < lruTime) {
        lruTime = entry.lastAccessTime;
        lruKey = key;
      }
    }

    if (lruKey !== null) {
      const entry = this.store.get(lruKey)!;
      clearTimeout(entry.timerId);
      this.store.delete(lruKey);
      this.onEvict?.(lruKey, entry.value);
    }
  }
}
