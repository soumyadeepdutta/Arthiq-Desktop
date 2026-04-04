import type { AuthProviderKind } from "../auth/auth.types.js";
import type { EmailService } from "./email.service.js";
import { contentHash } from "./email-content-hash.js";

export interface EmailFetchServiceAccount {
  account_id: string;
  provider: string;
}

export interface EmailFetchServiceSyncState {
  last_sync_at: string | null;
  cursor: string | null;
}

export interface EmailFetchServiceDeps {
  getAccount: (accountId: string) => Promise<EmailFetchServiceAccount | null>;
  getSyncState: (accountId: string) => Promise<EmailFetchServiceSyncState | null>;
  upsertSyncState: (params: {
    accountId: string;
    lastSyncAt: string | null;
    cursor?: string | null;
  }) => Promise<void>;
  insertEmailRaw: (params: {
    accountId: string;
    provider: string;
    messageId: string;
    contentHash: string;
    rawPayload: string;
    receivedAt: string;
  }) => Promise<{ inserted: boolean; skippedReason?: "provider_id" | "hash" }>;
  getAccessToken: (accountId: string) => Promise<string>;
  /** Called after each fetch batch with cumulative counts. Enables live progress. */
  onBatchComplete?: (stats: {
    fetched: number;
    inserted: number;
    skipped_provider_id: number;
    skipped_hash: number;
  }) => void;
  /** When false, sync exits after current batch (pause). */
  getShouldContinue?: () => boolean;
}

export interface EmailFetchSyncResult {
  fetched: number;
  inserted: number;
  skipped_provider_id: number;
  skipped_hash: number;
}

/** Hard stop: sync will not fetch more than this many pages (prevents infinite loop). */
const MAX_SYNC_PAGES = 1000;

/**
 * Fetches emails for an account in batches, persists them via injected insertEmailRaw,
 * and updates sync_state. Uses since/cursor from sync_state for incremental sync.
 */
export class EmailFetchService {
  constructor(private readonly emailService: EmailService) {}

  async sync(accountId: string, deps: EmailFetchServiceDeps): Promise<EmailFetchSyncResult> {
    const account = await deps.getAccount(accountId);
    if (!account) {
      throw new Error(`Account not found: ${accountId}`);
    }
    const providerKind = account.provider as AuthProviderKind;
    if (providerKind !== "outlook" && providerKind !== "gmail") {
      throw new Error(`Unsupported provider: ${providerKind}`);
    }

    const syncState = await deps.getSyncState(accountId);
    let since: Date | undefined;
    if (syncState?.last_sync_at) {
      const t = new Date(syncState.last_sync_at).getTime();
      if (!isNaN(t)) since = new Date(t);
    }
    let pageToken: string | undefined = syncState?.cursor ?? undefined;

    let fetched = 0;
    let inserted = 0;
    let skipped_provider_id = 0;
    let skipped_hash = 0;

    const getAccessToken = () => deps.getAccessToken(accountId);

    const DEBUG_SYNC = false;
    const debugLog = (...args: unknown[]): void => {
      if (DEBUG_SYNC) console.log("[SyncDebug:fetch]", ...args);
    };

    let pageCount = 0;
    for (;;) {
      if (pageCount >= MAX_SYNC_PAGES) break;
      pageCount += 1;
      debugLog("provider fetch", accountId, "since:", since?.toISOString(), "pageToken:", pageToken ? "yes" : "no");
      const result = await this.emailService.fetchEmails(
        accountId,
        providerKind,
        getAccessToken,
        { since, pageToken }
      );

      for (const raw of result.emails) {
        fetched += 1;
        const hash = contentHash(raw.subject, raw.from, raw.bodyPreview, raw.receivedAt);
        const payload = JSON.stringify(raw);
        const insertResult = await deps.insertEmailRaw({
          accountId,
          provider: account.provider,
          messageId: raw.id,
          contentHash: hash,
          rawPayload: payload,
          receivedAt: raw.receivedAt,
        });
        if (insertResult.inserted) {
          inserted += 1;
        } else if (insertResult.skippedReason === "hash") {
          skipped_hash += 1;
        } else {
          skipped_provider_id += 1;
        }
      }

      debugLog("batch done", "emails this batch:", result.emails.length, "nextPageToken:", result.nextPageToken ? "yes" : "no", "total fetched:", fetched);
      deps.onBatchComplete?.({
        fetched,
        inserted,
        skipped_provider_id,
        skipped_hash,
      });

      const nextPageToken = result.nextPageToken;
      const now = new Date().toISOString();
      await deps.upsertSyncState({
        accountId,
        lastSyncAt: now,
        cursor: nextPageToken ?? null,
      });

      if (deps.getShouldContinue?.() === false) break;
      if (!nextPageToken) break;
      pageToken = nextPageToken;
    }

    return { fetched, inserted, skipped_provider_id, skipped_hash };
  }
}
