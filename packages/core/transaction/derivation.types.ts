/**
 * In-memory derived transaction from rule-based parsing (no DB).
 */
export interface DerivedTransaction {
  amount: number;
  currency?: string;
  transaction_date: string;
  merchant_raw: string;
  /** Cleaned name for storage (lowercase, stopwords removed). */
  merchant_normalized?: string;
  transaction_type?: string;
  categoryCode: string;
  confidence: number;
}

/** Reason derivation produced no transaction (diagnostic only, not persisted). */
export type SkipReason =
  | "skip_phrases"
  | "no_amount"
  | "no_debit_credit_keyword"
  | "low_confidence"
  | "otp_like_body";

/** Result of derive(); debug is for troubleshooting edge cases only. */
export interface DeriveResult {
  transactions: DerivedTransaction[];
  debug?: {
    skipReason?: SkipReason;
    matchedRules: string[];
  };
}
