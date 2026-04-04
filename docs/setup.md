# Arthiq – Setup

Local and development setup. See [architecture.md](architecture.md) for system design.

## Prerequisites

- **Node.js** – LTS (see root [package.json](../package.json))
- **Windows** – Development is Windows-first; avoid Linux/macOS-only commands and symlinks

## Local / development

1. **Clone** the repository (if applicable).
2. **Install dependencies:**
   ```bash
   npm install
   ```
   This runs `build:db`, `build:core`, and the copy-workspace-deps script (see root `package.json`).
3. **Environment:** If needed, use a `.env` file in the project root (do not commit secrets). No cloud keys are required for local-only operation; email OAuth uses the system browser and OS keychain.
4. **Build and run:**
   ```bash
   npm run build
   npm start
   ```
   Or in one step: `npm start` (runs build then Electron).

## Key scripts (root)

| Script | Purpose |
|--------|--------|
| `npm install` | Install deps, build db and core, copy workspace deps |
| `npm run build` | Build TypeScript and renderer |
| `npm run build:ts` | Build db, core, copy deps, build desktop (main + preload) |
| `npm run build:renderer` | Vite build for renderer |
| `npm start` | Build then start Electron app |
| `npm run build:windows` | Production Windows build: clean `dist/`, set NODE_ENV=production, build, then run electron-builder (NSIS x64). Output: `dist/Arthiq Setup X.X.X.exe`. |

The packaged app’s main entry is `apps/desktop/dist/main/main.js` (CommonJS). The renderer remains ESM (Vite).

## Release checklist (smoke test)

Before publishing a Windows installer, verify on a clean machine (or VM):

- [ ] App launches without crash
- [ ] Dashboard loads (summary, trend, categories)
- [ ] Settings page opens
- [ ] Sync can be started (if OAuth is configured)
- [ ] Clear all data works (Settings → Data → Clear all data; confirm with phrase)
- [ ] App closes cleanly (no hang or crash on exit)

Manual verification only; no automation required.

## Project layout

- **packages/** – Shared packages (e.g. `db`, `core`)
- **apps/desktop/** – Electron main and renderer
- **docs/** – Project documentation (this folder)

For build and file-structure rules, see [architecture.md](architecture.md).
