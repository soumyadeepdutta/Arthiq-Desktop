import * as crypto from "node:crypto";

/**
 * Normalize a string for hashing: trim, lowercase, collapse internal whitespace to a single space.
 */
export function normalizeString(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Normalize received date to YYYY-MM-DD. Invalid dates yield '1970-01-01' deterministically.
 */
export function normalizeReceivedDate(receivedAt: string): string {
  const t = new Date(receivedAt).getTime();
  if (!Number.isFinite(t)) return "1970-01-01";
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Deterministic content hash for deduplication: SHA256( normalized subject + normalized from + normalized body + received date YYYY-MM-DD ).
 */
export function contentHash(
  subject: string,
  from: string,
  bodyPreview: string,
  receivedAt: string
): string {
  const sub = normalizeString(subject);
  const fr = normalizeString(from);
  const body = normalizeString(bodyPreview);
  const date = normalizeReceivedDate(receivedAt);
  const input = `${sub}${fr}${body}${date}`;
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}
