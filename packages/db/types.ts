export interface AccountRow {
  id: number;
  account_id: string;
  provider: string;
  email: string;
  status: string;
  created_at: string;
}

export interface EmailRawRow {
  id: number;
  account_id: string;
  provider: string;
  message_id: string;
  content_hash: string | null;
  raw_payload: string;
  received_at: string;
}

export interface TransactionRow {
  id: number;
  email_id: number;
  amount: number;
  date: string;
  category_id: string | null;
  merchant_id: number | null;
  created_at: string;
  category_suggestion: string | null;
  classifier_confidence: number | null;
  model_version: string | null;
  category_ai: string | null;
  category_user: string | null;
}

export interface CategoryRow {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  created_at: string;
  updated_at: string;
}

export interface MerchantRow {
  id: number;
  name: string;
}
