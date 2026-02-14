interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

export class Cache<K, V> {
  private store = new Map<K, CacheEntry<V>>();
  private readonly maxSize: number;
  private readonly ttlMs: number;

  constructor(maxSize: number = 1000, ttlMs: number = 60_000) {
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }

    return entry.value;
  }

  set(key: K, value: V, ttlMs?: number): void {
    if (this.store.size >= this.maxSize) {
      this.evict();
    }

    this.store.set(key, {
      value,
      expiresAt: Date.now() + (ttlMs ?? this.ttlMs),
    });
  }

  has(key: K): boolean {
    return this.get(key) !== undefined;
  }

  delete(key: K): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }

  private evict(): void {
    const now = Date.now();

    // Remove expired entries first
    for (const [key, entry] of this.store) {
      if (now > entry.expiresAt) {
        this.store.delete(key);
      }
    }

    // If still over capacity, remove oldest entries
    if (this.store.size >= this.maxSize) {
      const keysToRemove = this.store.size - this.maxSize + 1;
      const iterator = this.store.keys();
      for (let i = 0; i < keysToRemove; i++) {
        const { value: key } = iterator.next();
        if (key !== undefined) {
          this.store.delete(key);
        }
      }
    }
  }
}
