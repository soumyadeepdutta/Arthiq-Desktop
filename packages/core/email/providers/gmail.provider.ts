import type { EmailProvider } from "../email.provider.js";
import type { FetchOptions, FetchResult, RawEmail } from "../email.types.js";

const GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

type TokenSource = string | (() => Promise<string>);

function getToken(source: TokenSource): Promise<string> {
  return typeof source === "function" ? source() : Promise.resolve(source);
}

interface GmailMessageListEntry {
  id?: string | null;
  threadId?: string | null;
}

interface GmailMessageListResponse {
  messages?: GmailMessageListEntry[] | null;
  nextPageToken?: string | null;
}

interface GmailMessagePart {
  mimeType?: string | null;
  body?: { data?: string | null; size?: number } | null;
  parts?: GmailMessagePart[] | null;
  headers?: Array<{ name?: string; value?: string }> | null;
}

interface GmailMessage {
  id?: string | null;
  threadId?: string | null;
  labelIds?: string[] | null;
  snippet?: string | null;
  internalDate?: string | null;
  payload?: GmailMessagePart | null;
}

function getHeader(payload: GmailMessagePart | null | undefined, name: string): string {
  const headers = payload?.headers ?? [];
  const lower = name.toLowerCase();
  const h = headers.find(
    (x) => (x.name ?? "").toLowerCase() === lower
  );
  return (h?.value ?? "").trim();
}

function decodeBody(part: GmailMessagePart | null | undefined): string {
  if (!part?.body?.data) return "";
  try {
    return atob(part.body.data.replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return "";
  }
}

function getBodyPreview(
  payload: GmailMessagePart | null | undefined,
  snippet?: string | null
): string {
  if (snippet) return snippet;
  const plain = findPartByMimeType(payload, "text/plain");
  const html = findPartByMimeType(payload, "text/html");
  const text = decodeBody(plain) || decodeBody(html);
  return text.slice(0, 500).replace(/\s+/g, " ").trim();
}

function findPartByMimeType(
  part: GmailMessagePart | null | undefined,
  mimeType: string
): GmailMessagePart | null {
  if (!part) return null;
  if ((part.mimeType ?? "").toLowerCase() === mimeType) return part;
  const parts = part.parts ?? [];
  for (const p of parts) {
    const found = findPartByMimeType(p, mimeType);
    if (found) return found;
  }
  return null;
}

function toRawEmail(msg: GmailMessage): RawEmail {
  const payload = msg.payload;
  const subject = getHeader(payload, "Subject");
  const from = getHeader(payload, "From");
  const internalDate = msg.internalDate ?? "";
  const receivedAt =
    internalDate && !isNaN(Number(internalDate))
      ? new Date(Number(internalDate)).toISOString()
      : internalDate || new Date(0).toISOString();
  const bodyPreview = getBodyPreview(payload, msg.snippet) || (msg.snippet ?? "");
  return {
    id: msg.id ?? "",
    subject,
    bodyPreview,
    from,
    receivedAt,
  };
}

export class GmailProvider implements EmailProvider {
  readonly provider = "gmail" as const;
  private tokenSource: TokenSource;

  constructor(accessTokenOrGetter: TokenSource) {
    this.tokenSource = accessTokenOrGetter;
  }

  async connect(): Promise<{ email: string }> {
    const token = await getToken(this.tokenSource);
    const res = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Gmail userinfo failed: ${res.status} ${text}`);
    }
    const data = (await res.json()) as { email?: string };
    return { email: data.email ?? "" };
  }

  async fetchEmails(options: FetchOptions): Promise<FetchResult> {
    const token = await getToken(this.tokenSource);
    const batchSize = Math.min(options.batchSize, 100);
    const params = new URLSearchParams();
    params.set("maxResults", String(batchSize));
    if (options.pageToken) params.set("pageToken", options.pageToken);
    const queryParts: string[] = [];
    if (options.since) {
      queryParts.push(`after:${Math.floor(options.since.getTime() / 1000)}`);
    }
    if (options.until) {
      queryParts.push(`before:${Math.floor(options.until.getTime() / 1000)}`);
    }
    if (queryParts.length > 0) {
      params.set("q", queryParts.join(" "));
    }
    const listUrl = `${GMAIL_BASE}/messages?${params.toString()}`;
    const listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!listRes.ok) {
      const text = await listRes.text();
      throw new Error(`Gmail messages list failed: ${listRes.status} ${text}`);
    }
    const listData = (await listRes.json()) as GmailMessageListResponse;
    const messages = listData.messages ?? [];
    const nextPageToken = listData.nextPageToken ?? undefined;

    const emails: RawEmail[] = [];
    for (const entry of messages) {
      const id = entry.id;
      if (!id) continue;
      const getUrl = `${GMAIL_BASE}/messages/${id}?format=full`;
      const getRes = await fetch(getUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!getRes.ok) continue;
      const msg = (await getRes.json()) as GmailMessage;
      emails.push(toRawEmail(msg));
    }

    return { emails, nextPageToken };
  }

  async revoke(): Promise<void> {
    this.tokenSource = "";
  }
}
