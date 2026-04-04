import type { EmailProvider } from "../email.provider.js";
import type { FetchOptions, FetchResult, RawEmail } from "../email.types.js";

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";
const MESSAGES_SELECT = "id,subject,bodyPreview,from,receivedDateTime";

type TokenSource = string | (() => Promise<string>);

function getToken(source: TokenSource): Promise<string> {
  return typeof source === "function" ? source() : Promise.resolve(source);
}

interface GraphEmailAddress {
  name?: string | null;
  address?: string | null;
}

interface GraphRecipient {
  emailAddress?: GraphEmailAddress | null;
}

interface GraphMessage {
  id?: string | null;
  subject?: string | null;
  bodyPreview?: string | null;
  from?: GraphRecipient | null;
  receivedDateTime?: string | null;
}

interface GraphMessagesResponse {
  value?: GraphMessage[] | null;
  "@odata.nextLink"?: string | null;
}

function mapFrom(recipient: GraphRecipient | null | undefined): string {
  const addr = recipient?.emailAddress;
  if (!addr?.address) return "";
  const { name, address } = addr;
  if (name?.trim()) return `${name.trim()} <${address}>`;
  return address;
}

function toRawEmail(msg: GraphMessage): RawEmail {
  const received = msg.receivedDateTime ?? "";
  const receivedAt =
    received && !isNaN(Date.parse(received))
      ? new Date(received).toISOString()
      : received || new Date(0).toISOString();
  return {
    id: msg.id ?? "",
    subject: msg.subject ?? "",
    bodyPreview: msg.bodyPreview ?? "",
    from: mapFrom(msg.from ?? null),
    receivedAt,
  };
}

export class OutlookProvider implements EmailProvider {
  readonly provider = "outlook" as const;
  private tokenSource: TokenSource;

  constructor(accessTokenOrGetter: TokenSource) {
    this.tokenSource = accessTokenOrGetter;
  }

  async connect(): Promise<{ email: string }> {
    const token = await getToken(this.tokenSource);
    const url = `${GRAPH_BASE}/me?$select=mail`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Graph /me failed: ${res.status} ${text}`);
    }
    const data = (await res.json()) as { mail?: string | null };
    const email = data.mail ?? "";
    return { email };
  }

  async fetchEmails(options: FetchOptions): Promise<FetchResult> {
    const token = await getToken(this.tokenSource);
    let url: string;

    if (options.pageToken) {
      url = options.pageToken;
    } else {
      const params = new URLSearchParams();
      params.set("$select", MESSAGES_SELECT);
      params.set("$top", String(options.batchSize));
      const filterParts: string[] = [];
      if (options.since) {
        filterParts.push(`receivedDateTime ge ${options.since.toISOString()}`);
      }
      if (options.until) {
        filterParts.push(`receivedDateTime le ${options.until.toISOString()}`);
      }
      if (filterParts.length > 0) {
        params.set("$filter", filterParts.join(" and "));
      }
      url = `${GRAPH_BASE}/me/mailFolders/inbox/messages?${params.toString()}`;
    }

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Graph inbox messages failed: ${res.status} ${text}`);
    }

    const data = (await res.json()) as GraphMessagesResponse;
    const value = data.value ?? [];
    const emails: RawEmail[] = value.map(toRawEmail);
    const nextPageToken = data["@odata.nextLink"] ?? undefined;

    return { emails, nextPageToken };
  }

  async revoke(): Promise<void> {
    this.tokenSource = "";
  }
}
