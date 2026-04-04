import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import path from "path";
import { nativeTheme, type WebContents } from "electron";

const CONFIG_FILENAME = "arthiq-config.json";

export type ThemePreference = "system" | "light" | "dark";
export type EffectiveTheme = "light" | "dark";

export interface ThemeState {
  preference: ThemePreference;
  effectiveTheme: EffectiveTheme;
}

export interface SettingsState {
  theme: ThemePreference;
  lastSyncAt: string | null;
}

export class ThemeService {
  private readonly configPath: string;
  private preference: ThemePreference = "system";
  private lastSyncAt: string | null = null;
  private subscribers = new Set<WebContents>();

  constructor(userDataPath: string) {
    this.configPath = path.join(userDataPath, CONFIG_FILENAME);
    this.loadConfig();
  }

  getLastSyncAt(): string | null {
    return this.lastSyncAt;
  }

  setLastSyncAt(iso: string): void {
    this.lastSyncAt = iso;
    this.saveConfig();
  }

  clearLastSyncAt(): void {
    this.lastSyncAt = null;
    this.saveConfig();
  }

  getSettings(): SettingsState {
    return {
      theme: this.preference,
      lastSyncAt: this.lastSyncAt,
    };
  }

  getState(): ThemeState {
    return {
      preference: this.preference,
      effectiveTheme: this.getEffectiveTheme(),
    };
  }

  getEffectiveTheme(): EffectiveTheme {
    if (this.preference !== "system") {
      return this.preference;
    }
    return nativeTheme.shouldUseDarkColors ? "dark" : "light";
  }

  setPreference(preference: ThemePreference): ThemeState {
    this.preference = preference;
    this.saveConfig();
    this.applyToNativeTheme();
    const state = this.getState();
    this.notifySubscribers(state);
    return state;
  }

  applySavedPreference(): void {
    this.applyToNativeTheme();
    this.setupNativeThemeListener();
  }

  addSubscriber(webContents: WebContents): void {
    this.subscribers.add(webContents);
    webContents.on("destroyed", () => this.subscribers.delete(webContents));
  }

  removeSubscriber(webContents: WebContents): void {
    this.subscribers.delete(webContents);
  }

  private loadConfig(): void {
    try {
      if (existsSync(this.configPath)) {
        const raw = readFileSync(this.configPath, "utf-8");
        const data = JSON.parse(raw) as { theme?: string; lastSyncAt?: string };
        if (
          data.theme === "system" ||
          data.theme === "light" ||
          data.theme === "dark"
        ) {
          this.preference = data.theme;
        }
        if (typeof data.lastSyncAt === "string" && data.lastSyncAt !== "") {
          this.lastSyncAt = data.lastSyncAt;
        }
      }
    } catch {
      // keep defaults
    }
  }

  private saveConfig(): void {
    try {
      const dir = path.dirname(this.configPath);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      writeFileSync(
        this.configPath,
        JSON.stringify(
          { theme: this.preference, lastSyncAt: this.lastSyncAt },
          null,
          2
        ),
        "utf-8"
      );
    } catch {
      // non-fatal
    }
  }

  private applyToNativeTheme(): void {
    const source =
      this.preference === "system"
        ? "system"
        : this.preference === "dark"
          ? "dark"
          : "light";
    nativeTheme.themeSource = source;
  }

  private setupNativeThemeListener(): void {
    nativeTheme.on("updated", () => {
      if (this.preference !== "system") return;
      const state = this.getState();
      this.notifySubscribers(state);
    });
  }

  private notifySubscribers(state: ThemeState): void {
    for (const wc of this.subscribers) {
      if (!wc.isDestroyed()) {
        wc.send("arthiq:theme:updated", state);
      }
    }
  }
}
