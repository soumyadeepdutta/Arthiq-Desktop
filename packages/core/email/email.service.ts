import type { AuthProviderKind } from "../auth/auth.types.js";
import type { FetchOptions, RawEmail } from "./email.types.js";
import { OutlookProvider } from "./providers/outlook.provider.js";
import { GmailProvider } from "./providers/gmail.provider.js";

const DEFAULT_BATCH_SIZE = 50;
const OUTLOOK_BATCH_SIZE = 100;

export interface FetchEmailsOptions {
  since?: Date;
  until?: Date;
  pageToken?: string;
  batchSize?: number;
}

export interface FetchEmailsResult {
  fetchedCount: number;
  emails: RawEmail[];
  nextPageToken?: string;
}

export class EmailService {
  /**
   * Fetches one page of emails for the account.
   * No OAuth logic; caller supplies a token getter (e.g. from AuthService).
   */
  async fetchEmails(
    _accountId: string,
    providerKind: AuthProviderKind,
    getAccessToken: () => Promise<string>,
    options?: FetchEmailsOptions
  ): Promise<FetchEmailsResult> {
    const provider =
      providerKind === "outlook"
        ? new OutlookProvider(getAccessToken)
        : new GmailProvider(getAccessToken);

    const defaultBatch =
      providerKind === "outlook" ? OUTLOOK_BATCH_SIZE : DEFAULT_BATCH_SIZE;
    const batchSize = options?.batchSize ?? defaultBatch;
    const cappedBatch =
      providerKind === "outlook"
        ? Math.min(batchSize, OUTLOOK_BATCH_SIZE)
        : Math.min(batchSize, DEFAULT_BATCH_SIZE);
    const fetchOptions: FetchOptions = {
      batchSize: cappedBatch,
      since: options?.since,
      until: options?.until,
      pageToken: options?.pageToken,
    };
    const result = await provider.fetchEmails(fetchOptions);
    return {
      fetchedCount: result.emails.length,
      emails: result.emails,
      nextPageToken: result.nextPageToken,
    };
  }
}
