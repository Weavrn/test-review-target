export class Cache<K, V> {
  private store: Map<K, V> = new Map();
  private ttl: number;

  constructor(ttl: number) {
    this.ttl = ttl;
  }

  set(key: K, value: V): void {
    this.store.set(key, value);
    setTimeout(() => {
      this.store.delete(key);
    }, this.ttl);
  }

  get(key: K): V | undefined {
    return this.store.get(key);
  }

  clear(): void {
    this.store.clear();
  }
}
