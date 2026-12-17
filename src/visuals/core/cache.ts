/** Bound memory for procedural variants driven by continuously changing sliders. */
export function variantCache<K, V>(
  limit: number,
  build: (key: K) => V,
  release: (value: V) => void,
) {
  const entries = new Map<K, V>();
  return {
    get(key: K): V {
      const value = entries.get(key) ?? build(key);
      entries.delete(key);
      entries.set(key, value);
      if (entries.size > limit) {
        const oldest = entries.entries().next();
        if (!oldest.done) {
          entries.delete(oldest.value[0]);
          release(oldest.value[1]);
        }
      }
      return value;
    },
    dispose() {
      entries.forEach(release);
      entries.clear();
    },
  };
}
