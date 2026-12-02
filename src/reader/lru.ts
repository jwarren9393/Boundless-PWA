/** A tiny "keep the N most recently used" cache (a Map remembers insertion order). */
export class LruCache<K, V> {
  private readonly map = new Map<K, V>()
  private readonly limit: number

  constructor(limit: number) {
    this.limit = Math.max(1, limit)
  }

  get(key: K): V | undefined {
    const value = this.map.get(key)
    if (value !== undefined) {
      this.map.delete(key)
      this.map.set(key, value)
    }
    return value
  }

  set(key: K, value: V): void {
    this.map.delete(key)
    this.map.set(key, value)
    while (this.map.size > this.limit) {
      const oldest = this.map.keys().next().value as K
      this.map.delete(oldest)
    }
  }

  clear(): void {
    this.map.clear()
  }

  get size(): number {
    return this.map.size
  }
}

/** How many parsed chapters a book source keeps around (current, neighbours, a little history). */
export const CHAPTER_CACHE_SIZE = 8
