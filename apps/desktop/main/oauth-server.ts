import http from "http";

const PORT = 53682;
const HOST = "127.0.0.1";

export type OAuthProvider = "outlook" | "gmail";

export interface OAuthCallbackResult {
  provider: OAuthProvider;
  code: string | null;
  error: string | null;
}

export interface OAuthServerHandle {
  server: http.Server;
  close: () => Promise<void>;
}

function parseCallbackUrl(pathname: string): OAuthProvider | null {
  if (pathname === "/oauth/outlook/callback") return "outlook";
  if (pathname === "/oauth/gmail/callback") return "gmail";
  return null;
}

export function startOAuthServer(
  onCallback: (result: OAuthCallbackResult) => void
): Promise<OAuthServerHandle> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = req.url ?? "";
      const [pathname, search] = url.split("?");
      const provider = parseCallbackUrl(pathname);

      const sendResponse = (status: number, body: string) => {
        res.writeHead(status, {
          "Content-Type": "text/html; charset=utf-8",
        });
        res.end(body);
      };

      const html = (title: string, message: string) =>
        `<!DOCTYPE html><html><head><title>${title}</title></head><body><p>${message}</p></body></html>`;

      if (!provider) {
        sendResponse(404, html("Not found", "Not found"));
        return;
      }

      const params = new URLSearchParams(search);
      const code = params.get("code");
      const error = params.get("error");

      onCallback({ provider, code, error });

      if (error) {
        sendResponse(
          200,
          html("Auth failed", "You can close this window.")
        );
      } else {
        sendResponse(
          200,
          html("Success", "You can close this window.")
        );
      }
    });

    server.listen(PORT, HOST, () => {
      resolve({
        server,
        close: () =>
          new Promise((res) => {
            server.close(() => res());
          }),
      });
    });

    server.on("error", reject);
  });
}
