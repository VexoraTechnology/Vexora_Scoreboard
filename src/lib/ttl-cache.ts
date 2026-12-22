// Tiny time-based cache with in-flight sharing: a burst of visitors loading the same heavy public page costs one database round.
export function ttlCache<T>(load: () => Promise<T>, ttlMs: number): () => Promise<T> {
  let value: { at: number; data: T } | undefined;
  let inflight: Promise<T> | undefined;
  return async () => {
    if (value && Date.now() - value.at < ttlMs) return value.data;
    inflight ??= load().then((data) => { value = { at: Date.now(), data }; return data; }).finally(() => { inflight = undefined; });
    return inflight;
  };
}
