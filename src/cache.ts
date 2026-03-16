/**
 * Simple in-memory cache with TTL.
 */
export class Cache<T> {
  private store: Map<string, { value: T; expires: number }> = new Map();

  constructor(private defaultTTL: number = 60000) {}

  set(key: string, value: T, ttl?: number): void {
    this.store.set(key, {
      value,
      expires: Date.now() + (ttl || this.defaultTTL),
    });
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expires) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }

  // Clean up expired entries
  prune(): number {
    let pruned = 0;
    const now = Date.now();
    for (const [key, entry] of this.store) {
      if (now > entry.expires) {
        this.store.delete(key);
        pruned++;
      }
    }
    return pruned;
  }
}
