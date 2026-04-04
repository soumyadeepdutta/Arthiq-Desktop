/**
 * Normalized raw email shape (storage-ready, provider-agnostic).
 */
export interface RawEmail {
  id: string;
  subject: string;
  bodyPreview: string;
  from: string;
  receivedAt: string;
}

/**
 * Options for fetching emails (pagination and filters).
 */
export interface FetchOptions {
  since?: Date;
  until?: Date;
  batchSize: number;
  pageToken?: string;
}

/**
 * Result of a fetch with optional next page token.
 */
export interface FetchResult {
  emails: RawEmail[];
  nextPageToken?: string;
}
