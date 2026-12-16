import type { StorageLike } from "./envelope";

/**
 * In-memory StorageLike for unit tests, with optional fault
 * injection: fail every write, or fail specific reads/writes/removals
 * by key (return the error to throw, or a falsy value to proceed) —
 * used by the B-27/B-28 storage-failure and quota tests to fail one
 * document/phase at a time.
 */
export function createMemoryStorage(
  initial: Record<string, string> = {},
  options: {
    failWritesWith?: unknown;
    failSetItem?: (key: string, value: string) => unknown;
    failRemoveItem?: (key: string) => unknown;
    failGetItem?: (key: string) => unknown;
  } = {},
): StorageLike & { dump: () => Record<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => {
      const failure = options.failGetItem?.(key);
      if (failure) throw failure;
      return data.get(key) ?? null;
    },
    setItem: (key, value) => {
      if (options.failWritesWith) throw options.failWritesWith;
      const failure = options.failSetItem?.(key, value);
      if (failure) throw failure;
      data.set(key, value);
    },
    removeItem: (key) => {
      const failure = options.failRemoveItem?.(key);
      if (failure) throw failure;
      data.delete(key);
    },
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    dump: () => Object.fromEntries(data),
  };
}

export const quotaError = () =>
  Object.assign(new Error("quota exceeded"), { name: "QuotaExceededError", code: 22 });
