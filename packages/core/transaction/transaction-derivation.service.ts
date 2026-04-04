import type { RawEmail } from "../email/email.types.js";
import type { DeriveResult } from "./derivation.types.js";

const CATEGORY_UNCATEGORIZED = "Uncategorized";
const MIN_CONFIDENCE_TO_STORE = 40;

/**
 * Safety rules: never parse OTP-only, pure statements, balance-only, or marketing.
 * Enforced by skip phrases below.
 */
const SKIP_EMAIL_PHRASES = [
  /\botp\b/i,
  /\bone[- ]?time\s+password\b/i,
  /\b(account|monthly)\s+statement\b|\bstatement\s+(attached|download|enquir)\b/i,
  /\bbalance\s+enquir/i,
  /\bbalance\s+check\b/i,
  /\blimit\s+increase\b/i,
  /\bcredit\s+limit\s+increase\b/i,
  /\bpromotional\b/i,
  /\boffer\s+only\b/i,
  /\bterms\s+and\s+conditions\b/i,
  /\bunsubscribe\b/i,
];

/** Indian bank/wallet/UPI sender domains (lowercase); extract domain from from and check. */
const KNOWN_FINANCIAL_SENDER_DOMAINS = [
  "icicibank.com",
  "hdfcbank.com",
  "hdfcbank.net",
  "sbi.co.in",
  "axisbank.com",
  "kotak.com",
  "paytm.com",
  "phonepe.com",
  "ybl",
  "okaxis",
  "okicici",
  "okhdfcbank",
  "upi",
  "bank.",
  "gpay",
];

/** Transaction reference / completion phrases for implicit debit path. */
const TRANSACTION_REF_PATTERNS = [
  /transaction\s+reference/i,
  /ref\.?\s*no\.?/i,
  /txn\s*id/i,
  /\bUTR\b/i,
  /\bRRN\b/i,
  /reference\s+no\.?/i,
  /payment\s+successful/i,
  /upi\s+transaction\s+completed/i,
];

/** Keywords that make us prefer an amount (transaction amount, not balance). */
const AMOUNT_PREFERENCE_KEYWORDS = /\b(debited|deducted|spent|paid|credited|received|withdrawn|purchase)\b/i;

/** Text after amount that means we should ignore it (balance/limit). */
const AMOUNT_IGNORE_AFTER = /\b(available\s+balance|balance\s+is|balance\s+of|limit\s+of|limit\s+is)\b/i;

/** Indian currency amount: capture group 1 = numeric part. */
const AMOUNT_CANDIDATE_PATTERNS = [
  /(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/gi,
  /([\d,]+(?:\.\d{1,2})?)\s*(?:₹|INR|Rs\.?)/gi,
  /(?:debited|credited|deducted|spent|paid|withdrawn|received)\s*(?:of|:)?\s*(?:₹|INR|Rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)/gi,
  /(?:amount|amt\.?)\s*(?:₹|INR|Rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)/gi,
  /Amount\s*:\s*([\d,]+(?:\.\d{1,2})?)/gi,
  /Txn\s*Amt\.?\s*(?:INR\s*)?([\d,]+(?:\.\d{1,2})?)/gi,
  /(?:Paid|Spent)\s+([\d,]+(?:\.\d{1,2})?)\s*(?:via\s+UPI|INR)?/gi,
];

/** Standalone amount near "transaction"/"payment" (only when sender is financial). */
const AMOUNT_NEAR_TXN_PATTERN = /(?:transaction|payment|txn)\s*[\s\S]{0,60}?([\d,]+(?:\.\d{1,2})?)/gi;

const EXPENSE_KEYWORDS = /\b(debited|deducted|spent|paid|purchase|withdrawn)\b/i;
const INCOME_KEYWORDS = /\b(credited|received|refund|cashback)\b/i;

/** Explicit date in body: DD/MM/YYYY or DD-MM-YYYY (capture d,m,y). */
const EXPLICIT_DATE_PATTERNS = [
  /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/g,
  /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2})\b/g,
];

const MONTH_NAMES: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

/** DD Mon YY or DD Mon YYYY; Mon DD, YYYY. */
const EXPLICIT_DATE_MONTH_NAME_PATTERNS = [
  /(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{2,4})\b/gi,
  /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/gi,
];

/** Vague date refs we do not use as explicit date. */
const VAGUE_DATE = /\b(today|yesterday|tomorrow)\b/i;

/** Stopwords to remove from merchant name. */
const MERCHANT_STOPWORDS = /\b(bank|card|txn|transaction|payment|inr|rs|rupees|debited|credited|account|upi|id|no\.?|number)\b/gi;
/** Trailing noise: digits, IDs. */
const MERCHANT_NOISE = /\s*(?:\d{10,}|\b[A-Z]{2,}\d+)\s*$/gi;
/** Bank names to strip from merchant text (bank-agnostic normalization). */
const BANK_NAMES_FOR_MERCHANT_STRIP = [
  "icici bank",
  "hdfc bank",
  "axis bank",
  "state bank of india",
  "sbi ",
  " kotak",
  "kotak bank",
  "paytm",
  "phonepe",
  "gpay",
  "google pay",
];
/** Card/account masking to remove from merchant text. */
const CARD_ACCOUNT_MASK = /\b(?:card\s+ending|a\/c\s*\*+|account\s*\*+)\s*[\d*]+/gi;

function parseAmount(s: string): number {
  const cleaned = s.replace(/,/g, "");
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : Math.round(n * 100) / 100;
}

function shouldSkipEmail(combined: string): boolean {
  for (const re of SKIP_EMAIL_PHRASES) {
    if (re.test(combined)) return true;
  }
  return false;
}

/** Extract domain from From header (e.g. "Name <noreply@bank.com>" -> "bank.com"). */
function getSenderDomain(from: string): string {
  const angle = from.match(/<([^>]+)>/);
  const email = angle ? angle[1].trim() : from.trim();
  const at = email.indexOf("@");
  if (at === -1) return "";
  return email.slice(at + 1).toLowerCase();
}

function isKnownFinancialSender(from: string): boolean {
  const domain = getSenderDomain(from);
  if (!domain) return false;
  return KNOWN_FINANCIAL_SENDER_DOMAINS.some((d) => domain.includes(d));
}

/** Skip if body looks like OTP-only (very short, mostly digits). Do not skip short transaction alerts. */
function isOtpLikeBody(body: string): boolean {
  const trimmed = body.replace(/\s/g, "");
  if (trimmed.length < 4 || trimmed.length > 12) return false;
  if (/[rsinr₹]|debited|credited|paid|received|withdrawn|spent|deducted|amount|txn/i.test(body)) return false;
  const digitCount = (trimmed.match(/\d/g) ?? []).length;
  return digitCount >= 4 && digitCount >= trimmed.length * 0.7;
}

interface AmountCandidate {
  amount: number;
  index: number;
  snippet: string;
  nearKeyword: boolean;
  distanceToKeyword: number;
}

function findMinDistanceToKeyword(combined: string, amountIndex: number): { distance: number; near: boolean } {
  let minDist = combined.length;
  const kw = new RegExp(AMOUNT_PREFERENCE_KEYWORDS.source, "gi");
  let match: RegExpExecArray | null;
  while ((match = kw.exec(combined)) !== null) {
    const dist = Math.abs(match.index - amountIndex);
    if (dist < minDist) minDist = dist;
  }
  return { distance: minDist, near: minDist <= 80 };
}

function getTxnRefIndex(combined: string): number | null {
  let earliest: number | null = null;
  for (const re of TRANSACTION_REF_PATTERNS) {
    re.lastIndex = 0;
    const m = re.exec(combined);
    if (m && m.index !== undefined && (earliest === null || m.index < earliest)) {
      earliest = m.index;
    }
  }
  return earliest;
}

function findMinDistanceToDebitKeyword(combined: string, amountIndex: number): number {
  let minDist = combined.length;
  const kw = new RegExp(EXPENSE_KEYWORDS.source, "gi");
  let match: RegExpExecArray | null;
  while ((match = kw.exec(combined)) !== null) {
    const dist = Math.abs(match.index - amountIndex);
    if (dist < minDist) minDist = dist;
  }
  return minDist;
}

function collectAmountCandidates(combined: string, from: string): AmountCandidate[] {
  const candidates: AmountCandidate[] = [];
  const seen = new Set<string>();

  const addCandidate = (amount: number, index: number) => {
    if (amount <= 0 || amount > 50_000_000) return;
    const key = `${amount}-${index}`;
    if (seen.has(key)) return;
    seen.add(key);
    const after = combined.slice(index, index + 80);
    if (AMOUNT_IGNORE_AFTER.test(after)) return;
    const { distance: distanceToKeyword, near: nearKeyword } = findMinDistanceToKeyword(combined, index);
    candidates.push({
      amount,
      index,
      snippet: combined.slice(Math.max(0, index - 30), index + 60),
      nearKeyword,
      distanceToKeyword,
    });
  };

  for (const pattern of AMOUNT_CANDIDATE_PATTERNS) {
    pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(combined)) !== null) {
      const amount = parseAmount(m[1]);
      addCandidate(amount, m.index);
    }
  }

  if (isKnownFinancialSender(from)) {
    AMOUNT_NEAR_TXN_PATTERN.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = AMOUNT_NEAR_TXN_PATTERN.exec(combined)) !== null) {
      const amount = parseAmount(m[1]);
      addCandidate(amount, m.index + (m[0].length - m[1].length));
    }
  }

  return candidates;
}

function pickBestAmount(
  candidates: AmountCandidate[],
  combined: string,
  preferNearTxnRef: boolean
): number | null {
  if (candidates.length === 0) return null;
  const txnRefIndex = preferNearTxnRef ? getTxnRefIndex(combined) : null;
  const hasDebit = EXPENSE_KEYWORDS.test(combined);
  const hasCredit = INCOME_KEYWORDS.test(combined);
  const preferDebitWhenBoth = hasDebit && hasCredit;

  const withKeyword = candidates.filter((c) => c.nearKeyword);
  const pool = withKeyword.length > 0 ? withKeyword : candidates;

  pool.sort((a, b) => {
    if (txnRefIndex !== null) {
      const distA = Math.abs(a.index - txnRefIndex);
      const distB = Math.abs(b.index - txnRefIndex);
      if (distA !== distB) return distA - distB;
    }
    if (a.nearKeyword !== b.nearKeyword) return a.nearKeyword ? -1 : 1;
    if (preferDebitWhenBoth) {
      const debitDistA = findMinDistanceToDebitKeyword(combined, a.index);
      const debitDistB = findMinDistanceToDebitKeyword(combined, b.index);
      if (debitDistA !== debitDistB) return debitDistA - debitDistB;
    }
    if (a.distanceToKeyword !== b.distanceToKeyword) return a.distanceToKeyword - b.distanceToKeyword;
    return b.amount - a.amount;
  });
  return pool[0].amount;
}

function classifyDebitCredit(combined: string): { type: "debit" | "credit"; strength: "clear" | "weak" } {
  const isExpense = EXPENSE_KEYWORDS.test(combined);
  const isIncome = INCOME_KEYWORDS.test(combined);
  if (isExpense && !isIncome) return { type: "debit", strength: "clear" };
  if (isIncome && !isExpense) return { type: "credit", strength: "clear" };
  if (isExpense && isIncome) return { type: "debit", strength: "clear" };
  return { type: "debit", strength: "weak" };
}

function parseMonthToNum(monthStr: string): string {
  const key = monthStr.slice(0, 3).toLowerCase();
  return MONTH_NAMES[key] ?? "";
}

function parseTransactionDate(combined: string, receivedAt: string): { date: string; source: "explicit" | "received" } {
  if (VAGUE_DATE.test(combined)) {
    const received = new Date(receivedAt);
    if (!isNaN(received.getTime())) {
      return { date: received.toISOString().slice(0, 10), source: "received" };
    }
  }
  for (const pattern of EXPLICIT_DATE_MONTH_NAME_PATTERNS) {
    pattern.lastIndex = 0;
    const m = pattern.exec(combined);
    if (m) {
      const isDdMonYy = /^\d+$/.test(m[2]);
      const monthNum = isDdMonYy ? parseMonthToNum(m[2]) : parseMonthToNum(m[1]);
      if (!monthNum) continue;
      const day = isDdMonYy ? m[1].padStart(2, "0") : m[2].padStart(2, "0");
      const yearRaw = isDdMonYy ? m[3] : m[3];
      const year = yearRaw.length === 2 ? `20${yearRaw}` : yearRaw;
      const date = `${year}-${monthNum}-${day}`;
      const parsed = new Date(date);
      if (!isNaN(parsed.getTime())) return { date, source: "explicit" };
    }
  }
  for (const pattern of EXPLICIT_DATE_PATTERNS) {
    pattern.lastIndex = 0;
    const m = pattern.exec(combined);
    if (m) {
      const [, d, mth, y] = m;
      const year = y.length === 2 ? `20${y}` : y;
      const date = `${year}-${mth.padStart(2, "0")}-${d.padStart(2, "0")}`;
      const parsed = new Date(date);
      if (!isNaN(parsed.getTime())) return { date, source: "explicit" };
    }
  }
  const isoMatch = combined.match(/\d{4}-\d{2}-\d{2}/);
  if (isoMatch) return { date: isoMatch[0], source: "explicit" };
  const received = new Date(receivedAt);
  if (!isNaN(received.getTime())) {
    return { date: received.toISOString().slice(0, 10), source: "received" };
  }
  return { date: new Date().toISOString().slice(0, 10), source: "received" };
}

function extractMerchantRawAndSource(
  combined: string,
  from: string,
  subject: string
): { raw: string; source: "at_to" | "sender" | "subject" | "unknown" } {
  const atTo = /(?:at|to)\s+([A-Za-z0-9\s&.'-]{2,80}?)(?:\s+on\s+|\s+for\s+|\s*\.|$)/gi;
  let m = atTo.exec(combined);
  if (m) return { raw: m[1].trim(), source: "at_to" };
  const upi = /(?:to|pay)\s+([A-Za-z0-9._-]+)@([\w.-]+)/gi;
  m = upi.exec(combined);
  if (m) {
    const beforeAt = m[1].trim();
    if (beforeAt.length >= 2) return { raw: beforeAt, source: "at_to" };
  }
  if (from && from.trim()) {
    const cleaned = from.replace(/^["']|["']\s*$/g, "").replace(/<[^>]+>/g, "").trim();
    if (cleaned.length >= 2) return { raw: cleaned, source: "sender" };
  }
  if (subject && subject.trim().length >= 2) return { raw: subject.trim().slice(0, 80), source: "subject" };
  return { raw: "Unknown Merchant", source: "unknown" };
}

function normalizeMerchant(raw: string): string {
  let s = raw.toLowerCase().trim();
  for (const name of BANK_NAMES_FOR_MERCHANT_STRIP) {
    s = s.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
  }
  s = s.replace(CARD_ACCOUNT_MASK, " ").replace(/\s+/g, " ").trim();
  s = s.replace(MERCHANT_STOPWORDS, " ").replace(/\s+/g, " ").trim();
  s = s.replace(MERCHANT_NOISE, "").trim();
  return s || raw.trim() || "unknown";
}

function computeConfidence(opts: {
  amountNearKeyword: boolean;
  typeStrength: "clear" | "weak";
  dateSource: "explicit" | "received";
  merchantSource: "at_to" | "sender" | "subject" | "unknown";
  financialSenderAndTxnRef?: boolean;
}): number {
  let score = 50;
  if (opts.amountNearKeyword) score += 15;
  else score += 5;
  if (opts.typeStrength === "clear") score += 15;
  else score -= 5;
  if (opts.dateSource === "explicit") score += 10;
  if (opts.merchantSource === "at_to") score += 15;
  else if (opts.merchantSource === "sender") score += 5;
  else if (opts.merchantSource === "subject") score += 0;
  else score -= 10;
  if (opts.financialSenderAndTxnRef) score += 5;
  return Math.max(0, Math.min(100, score));
}


/**
 * Rule-based derivation: no AI. Deterministic, stateless, re-runnable.
 * Improves amount detection, debit/credit, date, merchant; confidence scoring; false positive reduction.
 * Safety: never parse OTP-only, pure statements, balance-only, or marketing (enforced by skip phrases).
 */
export class TransactionDerivationService {
  derive(rawEmail: RawEmail): DeriveResult {
    const subject = rawEmail.subject ?? "";
    const body = rawEmail.bodyPreview ?? "";
    const from = rawEmail.from ?? "";
    const combined = `${subject} ${body}`;
    const matchedRules: string[] = [];

    if (shouldSkipEmail(combined)) {
      return { transactions: [], debug: { skipReason: "skip_phrases", matchedRules: ["skip_phrases"] } };
    }
    if (isOtpLikeBody(body)) {
      return { transactions: [], debug: { skipReason: "otp_like_body", matchedRules: ["otp_like_body"] } };
    }

    const candidates = collectAmountCandidates(combined, from);
    const hasKeyword = EXPENSE_KEYWORDS.test(combined) || INCOME_KEYWORDS.test(combined);
    const financialSender = isKnownFinancialSender(from);
    const hasTxnRef = TRANSACTION_REF_PATTERNS.some((re) => re.test(combined));
    const useImplicitPath = !hasKeyword && financialSender && hasTxnRef;
    const amount = pickBestAmount(candidates, combined, useImplicitPath);
    const { type: transactionType, strength: typeStrength } = classifyDebitCredit(combined);

    if (amount == null || amount <= 0) {
      matchedRules.push("no_amount");
      return { transactions: [], debug: { skipReason: "no_amount", matchedRules } };
    }
    matchedRules.push("amount_found");

    if (!hasKeyword && !useImplicitPath) {
      matchedRules.push("no_debit_credit_keyword");
      return { transactions: [], debug: { skipReason: "no_debit_credit_keyword", matchedRules } };
    }
    if (useImplicitPath) matchedRules.push("implicit_debit_from_ref");

    const bestCandidate = candidates.find((c) => c.amount === amount);
    const amountNearKeyword = bestCandidate?.nearKeyword ?? false;
    const { date: transactionDate, source: dateSource } = parseTransactionDate(combined, rawEmail.receivedAt);
    const { raw: merchant_raw, source: merchantSource } = extractMerchantRawAndSource(combined, from, subject);
    const merchant_normalized = normalizeMerchant(merchant_raw);

    const confidence = computeConfidence({
      amountNearKeyword,
      typeStrength: useImplicitPath ? "weak" : typeStrength,
      dateSource,
      merchantSource,
      financialSenderAndTxnRef: useImplicitPath,
    });

    if (confidence < MIN_CONFIDENCE_TO_STORE) {
      matchedRules.push("low_confidence");
      return { transactions: [], debug: { skipReason: "low_confidence", matchedRules } };
    }

    if (typeStrength === "clear") matchedRules.push("debit_credit_clear");
    else matchedRules.push("debit_credit_weak");
    if (amountNearKeyword) matchedRules.push("amount_near_keyword");
    matchedRules.push(dateSource === "explicit" ? "date_explicit" : "date_received");
    matchedRules.push(`merchant_${merchantSource}`);

    const signedAmount = (useImplicitPath ? "debit" : transactionType) === "debit" ? -amount : amount;

    return {
      transactions: [
        {
          amount: signedAmount,
          currency: "INR",
          transaction_date: transactionDate,
          merchant_raw,
          merchant_normalized,
          transaction_type: useImplicitPath ? "debit" : transactionType,
          categoryCode: CATEGORY_UNCATEGORIZED,
          confidence,
        },
      ],
      debug: { matchedRules },
    };
  }
}
