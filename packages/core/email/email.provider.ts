import type { FetchOptions, FetchResult } from "./email.types.js";

export type EmailProviderKind = "outlook" | "gmail" | "imap";

export interface EmailProvider {
  readonly provider: EmailProviderKind;
  connect(): Promise<{ email: string }>;
  fetchEmails(options: FetchOptions): Promise<FetchResult>;
  revoke(): Promise<void>;
}
