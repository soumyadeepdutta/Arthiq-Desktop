import type { RawEmail } from "@arthiq/core";
import type { AuthProviderKind } from "@arthiq/core";
import { TransactionDerivationService, contentHash } from "@arthiq/core";
import type { EmailService } from "@arthiq/core";
import type { DuckDBConnection } from "@arthiq/db";
import type { SkipReason } from "@arthiq/core";
import { randomUUID } from "node:crypto";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

/** Hard stop: sync will not fetch more than this many pages per session. */
const MAX_PAGES_PER_SESSION = 200;
/** Hard stop: sync will not keep more than this many emails in memory per session. */
const MAX_EMAILS_PER_SESSION = 5000;

export type InteractiveSessionStage = "created" | "fetching" | "reviewing" | "completed" | "cancelled" | "limit_reached";

export interface InteractiveSyncEventPayload {
  sessionId: string;
  emailId: string;
  from: string;
  subject: string;
  receivedAt: string;
  bodyPreview: string;
  detection: { isTransactionalSuggestion: boolean; reason: string };
  parsing?:
    | { amount?: number; merchant?: string; direction?: "EXPENSE" | "INCOME" }
    | undefined;
  sessionStage?: InteractiveSessionStage;
}

export interface ProcessedEmail {
  emailId: string;
  raw: RawEmail;
  deriveResult: ReturnType<TransactionDerivationService["derive"]>;
}

export interface InteractiveSyncSessionDeps {
  getConnection: () => DuckDBConnection;
  listAccounts: (conn: DuckDBConnection) => Promise<Array<{ account_id: string; provider: string }>>;
  insertEmailRaw: (
    conn: DuckDBConnection,
    params: {
      accountId: string;
      provider: string;
      messageId: string;
      contentHash: string;
      rawPayload: string;
      receivedAt: string;
    }
  ) => Promise<{ inserted: boolean; skippedReason?: "provider_id" | "hash" }>;
  getEmailIdByAccountProviderMessage: (
    conn: DuckDBConnection,
    accountId: string,
    provider: string,
    messageId: string
  ) => Promise<number | null>;
  getEmailIdByContentHash: (conn: DuckDBConnection, contentHash: string) => Promise<number | null>;
  listCategories: (conn: DuckDBConnection) => Promise<Array<{ id: string; name: string }>>;
  getOrCreateByName: (conn: DuckDBConnection, name: string) => Promise<{ id: number }>;
  insertTransaction: (
    conn: DuckDBConnection,
    params: {
      emailId: number;
      amount: number;
      date: string;
      categoryId?: string | null;
      merchantId?: number | null;
      categorySuggestion?: string | null;
      categoryUser?: string | null;
    }
  ) => Promise<unknown>;
  getAccessToken: (accountId: string) => Promise<string>;
  emailService: EmailService;
  emitEvent: (payload: InteractiveSyncEventPayload) => void;
}

function skipReasonToLabel(reason: SkipReason | undefined): string {
  switch (reason) {
    case "skip_phrases":
      return "Filtered";
    case "no_amount":
      return "No amount";
    case "no_debit_credit_keyword":
      return "No debit/credit keyword";
    case "low_confidence":
      return "Low confidence";
    case "otp_like_body":
      return "OTP-like";
    default:
      return "Skipped";
  }
}

export class InteractiveSyncSession {
  readonly sessionId: string;
  readonly accountId: string;
  readonly fromDate: Date;
  readonly toDate: Date;
  readonly pageSize: number;
  private stage: InteractiveSessionStage = "created";
  private readonly overrides = new Map<string, { isTransactional?: boolean; category?: string }>();
  private readonly processed: ProcessedEmail[] = [];
  private cancelled = false;
  private readonly deps: InteractiveSyncSessionDeps;
  private readonly transactionDerivationService = new TransactionDerivationService();

  constructor(params: {
    sessionId: string;
    accountId: string;
    fromDate: Date;
    toDate: Date;
    pageSize: number;
    deps: InteractiveSyncSessionDeps;
  }) {
    this.sessionId = params.sessionId;
    this.accountId = params.accountId;
    this.fromDate = params.fromDate;
    this.toDate = params.toDate;
    this.pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, params.pageSize));
    this.deps = params.deps;
  }

  getStage(): InteractiveSessionStage {
    return this.stage;
  }

  getShouldContinue(): boolean {
    return !this.cancelled;
  }

  cancel(): void {
    this.cancelled = true;
    this.stage = "cancelled";
  }

  setOverride(emailId: string, patch: { isTransactional?: boolean; category?: string }): void {
    const current = this.overrides.get(emailId) ?? {};
    this.overrides.set(emailId, { ...current, ...patch });
  }

  private getFinalIsTransactional(emailId: string, initial: boolean): boolean {
    const o = this.overrides.get(emailId);
    if (o?.isTransactional !== undefined) return o.isTransactional;
    return initial;
  }

  private getFinalCategory(emailId: string, initialCategory: string | null): string | null {
    const o = this.overrides.get(emailId);
    if (o?.category !== undefined && o.category !== "") return o.category;
    return initialCategory;
  }

  async run(): Promise<void> {
    const conn = this.deps.getConnection();
    const accounts = await this.deps.listAccounts(conn);
    const account = accounts.find((a) => a.account_id === this.accountId);
    if (!account) {
      throw new Error(`Account not found: ${this.accountId}`);
    }
    const providerKind = account.provider as AuthProviderKind;
    if (providerKind !== "outlook" && providerKind !== "gmail") {
      throw new Error(`Unsupported provider: ${providerKind}`);
    }

    this.stage = "fetching";
    const getAccessToken = () => this.deps.getAccessToken(this.accountId);
    let pageToken: string | undefined;
    let pageCount = 0;

    do {
      if (!this.getShouldContinue()) break;
      if (pageCount >= MAX_PAGES_PER_SESSION) {
        this.stage = "limit_reached";
        this.deps.emitEvent({
          sessionId: this.sessionId,
          emailId: "",
          from: "",
          subject: "",
          receivedAt: "",
          bodyPreview: "",
          detection: { isTransactionalSuggestion: false, reason: "" },
          sessionStage: "limit_reached",
        });
        break;
      }

      const result = await this.deps.emailService.fetchEmails(
        this.accountId,
        providerKind,
        getAccessToken,
        {
          since: this.fromDate,
          until: this.toDate,
          pageToken,
          batchSize: this.pageSize,
        }
      );

      for (const raw of result.emails) {
        if (!this.getShouldContinue()) {
          this.stage = "cancelled";
          break;
        }
        if (this.processed.length >= MAX_EMAILS_PER_SESSION) {
          this.stage = "limit_reached";
          this.deps.emitEvent({
            sessionId: this.sessionId,
            emailId: "",
            from: "",
            subject: "",
            receivedAt: "",
            bodyPreview: "",
            detection: { isTransactionalSuggestion: false, reason: "" },
            sessionStage: "limit_reached",
          });
          pageToken = undefined;
          break;
        }

        const deriveResult = this.transactionDerivationService.derive(raw);
        const isTransactionalSuggestion = deriveResult.transactions.length > 0;

        this.processed.push({
          emailId: raw.id,
          raw,
          deriveResult,
        });

        const firstTxn = deriveResult.transactions[0];
        const parsing =
          firstTxn != null
            ? {
                amount: firstTxn.amount,
                merchant: firstTxn.merchant_normalized ?? firstTxn.merchant_raw,
                direction: (firstTxn.amount < 0 ? "EXPENSE" : "INCOME") as "EXPENSE" | "INCOME",
              }
            : undefined;
        const reason = isTransactionalSuggestion
          ? "Suggested transaction"
          : skipReasonToLabel(deriveResult.debug?.skipReason);

        this.deps.emitEvent({
          sessionId: this.sessionId,
          emailId: raw.id,
          from: raw.from ?? "",
          subject: raw.subject ?? "",
          receivedAt: raw.receivedAt ?? "",
          bodyPreview: (raw.bodyPreview ?? "").slice(0, 200),
          detection: { isTransactionalSuggestion, reason },
          parsing,
          sessionStage: this.stage,
        });
      }

      if (!this.getShouldContinue()) {
        this.stage = "cancelled";
      }
      pageCount += 1;
      pageToken = result.nextPageToken;
    } while (pageToken && this.getShouldContinue());

    if (this.stage === "fetching") {
      this.stage = "reviewing";
      this.deps.emitEvent({
        sessionId: this.sessionId,
        emailId: "",
        from: "",
        subject: "",
        receivedAt: "",
        bodyPreview: "",
        detection: { isTransactionalSuggestion: false, reason: "" },
        sessionStage: "reviewing",
      });
    }
  }

  async commit(): Promise<{ inserted: number; transactionsCreated: number }> {
    if (this.stage === "cancelled") {
      return { inserted: 0, transactionsCreated: 0 };
    }
    if (this.stage !== "reviewing" && this.stage !== "limit_reached") {
      return { inserted: 0, transactionsCreated: 0 };
    }
    this.stage = "completed";

    const conn = this.deps.getConnection();
    const accounts = await this.deps.listAccounts(conn);
    const account = accounts.find((a) => a.account_id === this.accountId);
    if (!account) return { inserted: 0, transactionsCreated: 0 };

    const categories = await this.deps.listCategories(conn);
    const categoryNameToId = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));

    let inserted = 0;
    let transactionsCreated = 0;

    for (const item of this.processed) {
      const finalTransactional = this.getFinalIsTransactional(
        item.emailId,
        item.deriveResult.transactions.length > 0
      );
      if (!finalTransactional) continue;

      const raw = item.raw;
      const hash = contentHash(raw.subject, raw.from, raw.bodyPreview, raw.receivedAt);
      const rawPayload = JSON.stringify(raw);

      const insertResult = await this.deps.insertEmailRaw(conn, {
        accountId: this.accountId,
        provider: account.provider,
        messageId: raw.id,
        contentHash: hash,
        rawPayload,
        receivedAt: raw.receivedAt,
      });

      let emailId: number | null = null;
      if (insertResult.inserted) {
        inserted += 1;
        emailId = await this.deps.getEmailIdByAccountProviderMessage(
          conn,
          this.accountId,
          account.provider,
          raw.id
        );
      } else if (insertResult.skippedReason === "provider_id") {
        emailId = await this.deps.getEmailIdByAccountProviderMessage(
          conn,
          this.accountId,
          account.provider,
          raw.id
        );
      } else if (insertResult.skippedReason === "hash") {
        emailId = await this.deps.getEmailIdByContentHash(conn, hash);
      }

      if (emailId == null) continue;

      const categoryUser = this.getFinalCategory(item.emailId, null);
      const categoryId =
        categoryUser != null && categoryUser.trim() !== ""
          ? categoryNameToId.get(categoryUser.toLowerCase().trim()) ?? null
          : null;

      const derived = this.transactionDerivationService.derive(raw);
      for (const d of derived.transactions) {
        const merchantName = d.merchant_normalized ?? d.merchant_raw;
        const merchant = await this.deps.getOrCreateByName(conn, merchantName);
        await this.deps.insertTransaction(conn, {
          emailId,
          amount: d.amount,
          date: d.transaction_date,
          categoryId: categoryId ?? undefined,
          merchantId: merchant.id,
          categorySuggestion: null,
          categoryUser: categoryUser ?? null,
        });
        transactionsCreated += 1;
      }
    }

    return { inserted, transactionsCreated };
  }
}

export function createInteractiveSyncSession(params: {
  accountId: string;
  fromDate: Date;
  toDate: Date;
  pageSize?: number;
  deps: InteractiveSyncSessionDeps;
}): InteractiveSyncSession {
  const sessionId = randomUUID();
  const pageSize = params.pageSize ?? DEFAULT_PAGE_SIZE;
  return new InteractiveSyncSession({
    sessionId,
    accountId: params.accountId,
    fromDate: params.fromDate,
    toDate: params.toDate,
    pageSize: Math.min(MAX_PAGE_SIZE, Math.max(1, pageSize)),
    deps: params.deps,
  });
}
