import type { AuthProvider, AuthTokens, TokenStore } from "../auth.types.js";

const REDIRECT_URI = "http://localhost:53682/oauth/gmail/callback";
const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "email",
  "profile",
  "openid",
].join(" ");

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";

function getConfig() {
  const clientId = process.env.AUTH_GOOGLE_CLIENT_SECRET_ID;
  const clientSecret = process.env.AUTH_GOOGLE_CLIENT_SECRET_VALUE;
  if (!clientId || !clientSecret) {
    throw new Error(
      "AUTH_GOOGLE_CLIENT_SECRET_ID and AUTH_GOOGLE_CLIENT_SECRET_VALUE must be set"
    );
  }
  return { clientId, clientSecret };
}

function getAuthUrl(clientId: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
}

async function requestTokens(
  body: URLSearchParams,
  clientId: string,
  clientSecret: string
): Promise<{ accessToken: string; refreshToken: string; expiresAt: number }> {
  body.set("client_id", clientId);
  body.set("client_secret", clientSecret);
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google token request failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as GoogleTokenResponse;
  const accessToken = data.access_token;
  const refreshToken = data.refresh_token;
  if (!accessToken) {
    throw new Error("Google token response missing access_token");
  }
  const expiresIn = data.expires_in ?? 3600;
  const expiresAt = Date.now() + expiresIn * 1000;
  return {
    accessToken,
    refreshToken: refreshToken ?? "",
    expiresAt,
  };
}

async function fetchEmail(accessToken: string): Promise<string> {
  const res = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google UserInfo failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as { email?: string };
  const email = (data.email ?? "").trim();
  if (!email) {
    throw new Error("Google UserInfo response missing email");
  }
  return email;
}

export class GmailAuthProvider implements AuthProvider {
  readonly provider = "gmail" as const;

  constructor(private readonly tokenStore: TokenStore) {}

  getConsentUrl(): string {
    const { clientId } = getConfig();
    return getAuthUrl(clientId);
  }

  async handleCallback(code: string): Promise<AuthTokens> {
    const { clientId, clientSecret } = getConfig();
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      client_secret: clientSecret,
    });
    const { accessToken, refreshToken, expiresAt } = await requestTokens(
      body,
      clientId,
      clientSecret
    );
    const email = await fetchEmail(accessToken);
    if (!email) {
      throw new Error("Gmail OAuth: could not fetch user email");
    }
    return {
      accessToken,
      refreshToken,
      expiresAt,
      email,
    };
  }

  async refresh(accountId: string): Promise<AuthTokens> {
    const raw = await this.tokenStore.get(accountId);
    if (!raw) {
      throw new Error(`No stored tokens for account: ${accountId}`);
    }
    const stored = JSON.parse(raw) as AuthTokens;
    const refreshToken = stored.refreshToken;
    if (!refreshToken) {
      throw new Error("No refresh token available");
    }
    const { clientId, clientSecret } = getConfig();
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    });
    const { accessToken, expiresAt } = await requestTokens(
      body,
      clientId,
      clientSecret
    );
    const email = stored.email || (await fetchEmail(accessToken));
    return {
      accessToken,
      refreshToken,
      expiresAt,
      email,
    };
  }

  async revoke(accountId: string): Promise<void> {
    await this.tokenStore.delete(accountId);
  }
}
