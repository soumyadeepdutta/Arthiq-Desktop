import { app, BrowserWindow } from "electron";
import path from "path";
import { existsSync } from "fs";
import { config as loadEnv } from "dotenv";
import { initDb } from "@arthiq/db";
import { registerIpcHandlers } from "./ipc/index.js";
import { ThemeService } from "./theme.service.js";
import { registerThemeIpc } from "./ipc/theme.ipc.js";

let quitting = false;

// __dirname is available in CommonJS (main process is compiled to CJS)

// Load .env only when file exists (dev) or when not in production; never bundle .env in installer
const envPath = path.resolve(__dirname, "..", "..", "..", "..", ".env");
if (process.env.NODE_ENV !== "production" && existsSync(envPath)) {
  loadEnv({ path: envPath });
}

// --- Global error handling: do not crash the app on uncaught errors ---
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err);
  // Do not rethrow; do not call process.exit(). App stays running.
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("[unhandledRejection]", reason, promise);
  // Do not rethrow. App stays running.
});

function createWindow(): void {
  const win = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: path.resolve(__dirname, "..", "preload", "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const rendererPath = path.resolve(__dirname, "..", "..", "renderer-dist", "index.html");
  win.loadFile(rendererPath);
  if (process.env.NODE_ENV !== "production") {
    win.webContents.openDevTools();
  }
}

app.whenReady().then(async () => {
  const userDataPath = app.getPath("userData");
  await initDb(userDataPath);

  const themeService = new ThemeService(userDataPath);
  themeService.applySavedPreference();
  registerThemeIpc(themeService);

  registerIpcHandlers({ themeService });

  createWindow();

  if (process.env.NODE_ENV !== "production") {
    setInterval(() => {
      const mem = process.memoryUsage();
      console.log(
        "[diagnostics] memory",
        "rss:", Math.round(mem.rss / 1024 / 1024), "MB",
        "heapUsed:", Math.round(mem.heapUsed / 1024 / 1024), "MB"
      );
    }, 60_000);
  }
});

app.on("before-quit", (event) => {
  if (!quitting) {
    quitting = true;
    event.preventDefault();
    app.quit();
  }
});

app.on("window-all-closed", () => {
  app.quit();
});

// Keep app open when renderer process crashes; reload the window so user can retry.
app.on("web-contents-created", (_e, contents) => {
  contents.on("render-process-gone", (_ev, details) => {
    console.error("[render-process-gone]", details);
    if (!contents.isDestroyed()) {
      const win = BrowserWindow.fromWebContents(contents);
      if (win && !win.isDestroyed()) {
        const rendererPath = path.resolve(__dirname, "..", "..", "renderer-dist", "index.html");
        contents.loadFile(rendererPath).catch((err) => console.error("[render-process-gone] reload failed", err));
      }
    }
  });
});
