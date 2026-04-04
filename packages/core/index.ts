export const CORE_VERSION = "0.1.0";

export type {
  RawEmail,
  FetchOptions,
  FetchResult,
} from "./email/email.types.js";
export type { EmailProvider, EmailProviderKind } from "./email/email.provider.js";
export { EmailService } from "./email/email.service.js";
export type { FetchEmailsOptions, FetchEmailsResult } from "./email/email.service.js";
export { contentHash } from "./email/email-content-hash.js";
export {
  EmailFetchService,
  type EmailFetchServiceDeps,
  type EmailFetchServiceAccount,
  type EmailFetchServiceSyncState,
  type EmailFetchSyncResult,
} from "./email/email-fetch.service.js";
export { OutlookProvider } from "./email/providers/outlook.provider.js";
export { GmailProvider } from "./email/providers/gmail.provider.js";

export type { DerivedTransaction, DeriveResult, SkipReason } from "./transaction/derivation.types.js";
export { TransactionDerivationService } from "./transaction/transaction-derivation.service.js";

export { normalizeCategoryCode, isValidCategoryCode } from "./category-codes.js";

export type {
  AuthProviderKind,
  AuthTokens,
  TokenStore,
  AuthProvider,
} from "./auth/auth.types.js";
export type { AuthServiceOptions } from "./auth/auth.service.js";
export { AuthService } from "./auth/auth.service.js";
export { OutlookAuthProvider } from "./auth/providers/outlook.auth.js";
export { GmailAuthProvider } from "./auth/providers/gmail.auth.js";
export type { KeytarLike } from "./auth/token.store.js";
export { createKeytarTokenStore } from "./auth/token.store.js";
