import type { StorageLike } from "./envelope";

/** In-memory StorageLike for unit tests, with optional quota failure. */
export function createMemoryStorage(
  initial: Record<string, string> = {},
  options: { failWritesWith?: unknown } = {},
): StorageLike & { dump: () => Record<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (options.failWritesWith) throw options.failWritesWith;
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    dump: () => Object.fromEntries(data),
  };
}

export const quotaError = () =>
  Object.assign(new Error("quota exceeded"), { name: "QuotaExceededError", code: 22 });
