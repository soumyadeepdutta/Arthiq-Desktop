import * as crypto from "node:crypto";
import type { AuthProvider, AuthTokens, TokenStore } from "../auth.types.js";

// ---------------------------------------------------------------------------
// PKCE – required for public clients (desktop app)
// ---------------------------------------------------------------------------
/** Generate a cryptographically secure code_verifier (43–128 chars, RFC 7636). */
function generateCodeVerifier(): string {
  const bytes = crypto.randomBytes(32);
  return base64UrlEncode(bytes);
}

/** code_challenge = BASE64URL(SHA256(code_verifier)). */
function generateCodeChallenge(verifier: string): string {
  const hash = crypto.createHash("sha256").update(verifier, "utf8").digest();
  return base64UrlEncode(hash);
}

function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// In-memory store for PKCE verifier (one Outlook OAuth flow at a time).
let pendingPkceVerifier: string | null = null;

// ---------------------------------------------------------------------------
// Microsoft OAuth config – single source of truth (Electron desktop = public client)
// ---------------------------------------------------------------------------
// Arthiq is a desktop app. Desktop apps are PUBLIC CLIENTS. Public clients
// MUST NOT use client_secret in token or refresh requests; doing so causes
// unauthorized_client. Only client_id, code/refresh_token, redirect_uri, grant_type.
//
// Tenant MUST be "common" to support both personal Microsoft accounts and
// work/school accounts. Do not make tenant configurable via env; it causes
// OAuth failures when the Azure app is set to "Accounts in any organizational
// directory and personal Microsoft accounts".
const MICROSOFT_TENANT = "common";

const REDIRECT_URI = "http://localhost:53682/oauth/outlook/callback";

/** Required scopes – all must be present for OAuth to work. */
const REQUIRED_SCOPES = [
  "openid",
  "profile",
  "offline_access",
  "https://graph.microsoft.com/Mail.Read",
  "https://graph.microsoft.com/User.Read",
] as const;

const SCOPES = [...REQUIRED_SCOPES].join(" ");

const AUTHORIZE_BASE = `https://login.microsoftonline.com/${MICROSOFT_TENANT}/oauth2/v2.0/authorize`;
const TOKEN_BASE = `https://login.microsoftonline.com/${MICROSOFT_TENANT}/oauth2/v2.0/token`;

// ---------------------------------------------------------------------------
// Scope validation – fail before OAuth if any required scope is missing
// ---------------------------------------------------------------------------
function validateScopes(): void {
  const scopeSet = new Set(SCOPES.split(" ").filter(Boolean));
  const missing: string[] = [];
  for (const required of REQUIRED_SCOPES) {
    if (!scopeSet.has(required)) {
      missing.push(required);
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `Microsoft OAuth: required scopes missing: ${missing.join(", ")}. Do not attempt OAuth.`
    );
  }
}

// Run once at module load so OAuth is never attempted with invalid scopes.
validateScopes();

// ---------------------------------------------------------------------------
// Authorize URL validation – fail fast if URL is invalid
// ---------------------------------------------------------------------------
function validateAuthorizeUrl(url: string): void {
  if (!url.includes("/common/")) {
    throw new Error(
      `Microsoft OAuth: authorize URL must contain /common/ (tenant). Got: ${url.slice(0, 80)}...`
    );
  }
  if (!url.includes("openid")) {
    throw new Error("Microsoft OAuth: authorize URL must contain openid scope.");
  }
  if (!url.includes("offline_access")) {
    throw new Error("Microsoft OAuth: authorize URL must contain offline_access scope.");
  }
  if (!url.includes("code_challenge=")) {
    throw new Error("Microsoft OAuth: authorize URL must contain code_challenge (PKCE required for public client).");
  }
  if (!url.includes("code_challenge_method=S256")) {
    throw new Error("Microsoft OAuth: authorize URL must contain code_challenge_method=S256.");
  }
}

// ---------------------------------------------------------------------------
// Desktop app = public client. Public clients MUST NOT use client_secret.
// Token exchange uses only: client_id, code or refresh_token, redirect_uri, grant_type.
// ---------------------------------------------------------------------------
function getConfig(): { clientId: string } {
  const clientId = process.env.AUTH_MICROSOFT_CLIENT_SECRET_ID;
  if (!clientId) {
    throw new Error("AUTH_MICROSOFT_CLIENT_SECRET_ID (client_id) must be set");
  }
  return { clientId };
}

function buildAuthorizeUrl(clientId: string, codeChallenge: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    response_mode: "query",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  return `${AUTHORIZE_BASE}?${params.toString()}`;
}

function getTokenUrl(): string {
  return TOKEN_BASE;
}

interface MicrosoftTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

async function requestTokens(body: URLSearchParams, clientId: string): Promise<AuthTokens> {
  // Public clients must not send client_secret.
  if (body.has("client_secret")) {
    throw new Error(
      "Microsoft OAuth (public client): client_secret must not be sent in token requests. Desktop apps are public clients; remove client_secret."
    );
  }
  // PKCE: authorization_code exchange must include code_verifier.
  if (body.get("grant_type") === "authorization_code" && !body.has("code_verifier")) {
    throw new Error(
      "Microsoft OAuth (PKCE): code_verifier must be sent when exchanging authorization_code. Public clients require PKCE."
    );
  }
  const tokenUrl = getTokenUrl();
  body.set("client_id", clientId);
  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Microsoft token request failed: ${res.status} ${text}`);
  }
  const data = (await res.json()) as MicrosoftTokenResponse;
  const accessToken = data.access_token;
  const refreshToken = data.refresh_token;
  if (!accessToken) {
    throw new Error("Microsoft token response missing access_token");
  }
  const expiresIn = data.expires_in ?? 3600;
  const expiresAt = Date.now() + expiresIn * 1000;

  let email = "";
  try {
    const meRes = await fetch("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (meRes.ok) {
      const me = (await meRes.json()) as { mail?: string; userPrincipalName?: string };
      email = me.mail ?? me.userPrincipalName ?? "";
    }
  } catch {
    // ignore
  }

  return {
    accessToken,
    refreshToken: refreshToken ?? "",
    expiresAt,
    email,
  };
}

export class OutlookAuthProvider implements AuthProvider {
  readonly provider = "outlook" as const;

  constructor(private readonly tokenStore: TokenStore) {}

  getConsentUrl(): string {
    const { clientId } = getConfig();
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);
    pendingPkceVerifier = codeVerifier;
    const url = buildAuthorizeUrl(clientId, codeChallenge);
    validateAuthorizeUrl(url);
    if (process.env.NODE_ENV !== "production") {
      console.log("[Outlook OAuth] Authorize URL:", url);
    }
    return url;
  }

  async handleCallback(code: string): Promise<AuthTokens> {
    const codeVerifier = pendingPkceVerifier;
    if (!codeVerifier) {
      throw new Error(
        "Microsoft OAuth (PKCE): code_verifier missing. Ensure getConsentUrl() was called before token exchange."
      );
    }
    pendingPkceVerifier = null;
    const { clientId } = getConfig();
    // Token exchange: client_id, code, redirect_uri, grant_type, code_verifier. No client_secret (public client).
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: codeVerifier,
    });
    return requestTokens(body, clientId);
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
    const { clientId } = getConfig();
    // Refresh token exchange: only client_id, refresh_token, grant_type. No client_secret (public client).
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
    });
    return requestTokens(body, clientId);
  }

  async revoke(accountId: string): Promise<void> {
    await this.tokenStore.delete(accountId);
  }
}
