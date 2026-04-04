import type { TokenStore } from "./auth.types.js";

/**
 * Minimal keytar-like interface so core does not depend on the keytar package.
 * Main process passes the keytar module when creating the store.
 * Token storage must only be invoked from main process (IPC handlers or services).
 * Do not import or use from renderer or preload.
 */
export interface KeytarLike {
  getPassword(service: string, account: string): Promise<string | null>;
  setPassword(service: string, account: string, password: string): Promise<void>;
  deletePassword(service: string, account: string): Promise<boolean>;
}

/**
 * Returns a TokenStore implementation backed by keytar.
 * Call from main process only with import keytar from "keytar" and a service name.
 */
export function createKeytarTokenStore(
  keytarModule: KeytarLike,
  serviceName: string
): TokenStore {
  return {
    async get(accountId: string): Promise<string | null> {
      return keytarModule.getPassword(serviceName, accountId);
    },
    async set(accountId: string, value: string): Promise<void> {
      await keytarModule.setPassword(serviceName, accountId, value);
    },
    async delete(accountId: string): Promise<void> {
      await keytarModule.deletePassword(serviceName, accountId);
    },
  };
}
