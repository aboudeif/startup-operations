import { VAULT } from "../../config/app-config";
import type { VaultFileRecord, VaultMeta } from "./vault-crypto";

/**
 * IndexedDB persistence for the secure document vault (M12).
 * localStorage is too small and string-only for files; IndexedDB
 * holds the encrypted records per startup. Only ciphertext and
 * wrapped keys are stored here (vault-crypto.ts) — this layer never
 * sees plaintext, passwords, or the raw data key.
 */

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this browser/context"));
      return;
    }
    const request = indexedDB.open(VAULT.dbName, VAULT.dbVersion);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VAULT.metaStore)) {
        db.createObjectStore(VAULT.metaStore, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(VAULT.fileStore)) {
        const files = db.createObjectStore(VAULT.fileStore, { keyPath: "id" });
        files.createIndex("startupId", "startupId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

async function transact<T>(
  storeNames: string[],
  mode: IDBTransactionMode,
  run: (stores: Record<string, IDBObjectStore>) => Promise<T> | T,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeNames, mode);
      const stores: Record<string, IDBObjectStore> = {};
      for (const name of storeNames) stores[name] = transaction.objectStore(name);
      let result: T;
      let failed = false;
      Promise.resolve(run(stores))
        .then((value) => {
          result = value;
        })
        .catch((error: unknown) => {
          failed = true;
          reject(error instanceof Error ? error : new Error(String(error)));
        });
      transaction.oncomplete = () => {
        if (!failed) resolve(result);
      };
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("IndexedDB transaction failed"));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
    });
  } finally {
    db.close();
  }
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

export async function loadVaultMeta(startupId: string): Promise<VaultMeta | null> {
  return transact([VAULT.metaStore], "readonly", async (stores) => {
    const meta = await requestToPromise(
      stores[VAULT.metaStore].get(startupId) as IDBRequest<VaultMeta | undefined>,
    );
    return meta ?? null;
  });
}

export async function saveVaultMeta(meta: VaultMeta): Promise<void> {
  await transact([VAULT.metaStore], "readwrite", (stores) => {
    stores[VAULT.metaStore].put(meta);
  });
}

export async function listVaultFiles(startupId: string): Promise<VaultFileRecord[]> {
  return transact([VAULT.fileStore], "readonly", (stores) =>
    requestToPromise(
      stores[VAULT.fileStore].index("startupId").getAll(startupId) as IDBRequest<VaultFileRecord[]>,
    ),
  );
}

export async function saveVaultFile(record: VaultFileRecord): Promise<void> {
  await transact([VAULT.fileStore], "readwrite", (stores) => {
    stores[VAULT.fileStore].put(record);
  });
}

export async function deleteVaultFile(fileId: string): Promise<void> {
  await transact([VAULT.fileStore], "readwrite", (stores) => {
    stores[VAULT.fileStore].delete(fileId);
  });
}

/**
 * Replace a startup's whole vault (meta + files) — used by protected
 * vault-backup import. One transaction, so a failure cannot leave a
 * meta pointing at half-imported files.
 */
export async function replaceVault(meta: VaultMeta, files: VaultFileRecord[]): Promise<void> {
  await transact([VAULT.metaStore, VAULT.fileStore], "readwrite", async (stores) => {
    const existing = await requestToPromise(
      stores[VAULT.fileStore].index("startupId").getAllKeys(meta.id),
    );
    for (const key of existing) stores[VAULT.fileStore].delete(key);
    stores[VAULT.metaStore].put(meta);
    for (const file of files) stores[VAULT.fileStore].put(file);
  });
}

/** Delete a startup's vault entirely (startup deletion / vault reset). */
export async function deleteVault(startupId: string): Promise<void> {
  await transact([VAULT.metaStore, VAULT.fileStore], "readwrite", async (stores) => {
    const existing = await requestToPromise(
      stores[VAULT.fileStore].index("startupId").getAllKeys(startupId),
    );
    for (const key of existing) stores[VAULT.fileStore].delete(key);
    stores[VAULT.metaStore].delete(startupId);
  });
}
