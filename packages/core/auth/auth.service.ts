import type {
  AuthProvider,
  AuthProviderKind,
  AuthTokens,
  TokenStore,
} from "./auth.types.js";
import { OutlookAuthProvider } from "./providers/outlook.auth.js";
import { GmailAuthProvider } from "./providers/gmail.auth.js";

const TOKEN_EXPIRY_BUFFER_MS = 60_000;

function parseStored(raw: string): AuthTokens {
  return JSON.parse(raw) as AuthTokens;
}

function isExpired(tokens: AuthTokens): boolean {
  return Date.now() >= tokens.expiresAt - TOKEN_EXPIRY_BUFFER_MS;
}

export interface AuthServiceOptions {
  tokenStore: TokenStore;
  openExternal: (url: string) => Promise<void>;
}

export class AuthService {
  private readonly providers: Map<AuthProviderKind, AuthProvider>;

  constructor(private readonly options: AuthServiceOptions) {
    const { tokenStore } = options;
    this.providers = new Map<AuthProviderKind, AuthProvider>([
      ["outlook", new OutlookAuthProvider(tokenStore)],
      ["gmail", new GmailAuthProvider(tokenStore)],
    ]);
  }

  getConsentUrl(provider: AuthProviderKind): string {
    const p = this.providers.get(provider);
    if (!p) throw new Error(`Unsupported provider: ${provider}`);
    return p.getConsentUrl();
  }

  async handleCallback(
    provider: AuthProviderKind,
    code: string
  ): Promise<AuthTokens> {
    const p = this.providers.get(provider);
    if (!p) throw new Error(`Unsupported provider: ${provider}`);
    return p.handleCallback(code);
  }

  setTokens(accountId: string, tokens: AuthTokens): Promise<void> {
    return this.options.tokenStore.set(
      accountId,
      JSON.stringify(tokens)
    );
  }

  async getTokens(accountId: string): Promise<AuthTokens | null> {
    const raw = await this.options.tokenStore.get(accountId);
    if (!raw) return null;
    const tokens = parseStored(raw);
    if (!isExpired(tokens)) return tokens;
    const providerKind = this.inferProvider(accountId);
    const p = this.providers.get(providerKind);
    if (!p) return tokens;
    const refreshed = await p.refresh(accountId);
    await this.options.tokenStore.set(
      accountId,
      JSON.stringify(refreshed)
    );
    return refreshed;
  }

  async revoke(accountId: string, provider: AuthProviderKind): Promise<void> {
    const p = this.providers.get(provider);
    if (p) await p.revoke(accountId);
  }

  /**
   * Returns a valid access token for the account (refreshes if expired).
   * Throws if no tokens or account unknown.
   */
  async getValidAccessToken(accountId: string): Promise<string> {
    const tokens = await this.getTokens(accountId);
    if (!tokens) throw new Error(`No tokens for account: ${accountId}`);
    return tokens.accessToken;
  }

  async openBrowserAndGetConsentUrl(
    provider: AuthProviderKind
  ): Promise<string> {
    const url = this.getConsentUrl(provider);
    await this.options.openExternal(url);
    return url;
  }

  private inferProvider(accountId: string): AuthProviderKind {
    if (accountId.startsWith("outlook:")) return "outlook";
    if (accountId.startsWith("gmail:")) return "gmail";
    throw new Error(`Cannot infer provider from accountId: ${accountId}`);
  }
}
