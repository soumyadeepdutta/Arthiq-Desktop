export type AuthProviderKind = "outlook" | "gmail";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  email: string;
}

export interface TokenStore {
  get(accountId: string): Promise<string | null>;
  set(accountId: string, value: string): Promise<void>;
  delete(accountId: string): Promise<void>;
}

export interface AuthProvider {
  readonly provider: AuthProviderKind;
  getConsentUrl(): string;
  handleCallback(code: string): Promise<AuthTokens>;
  refresh(accountId: string): Promise<AuthTokens>;
  revoke(accountId: string): Promise<void>;
}
