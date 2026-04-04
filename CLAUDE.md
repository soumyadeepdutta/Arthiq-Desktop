# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Arthiq is a privacy-first, local-only desktop expense analyzer that syncs emails (Gmail/Outlook), parses transactions, and categorizes them using an on-device ONNX-based ML classifier. All data stays in a local DuckDB database—no cloud, no telemetry.

## Common Commands

```bash
npm install          # Install dependencies, build db and core packages, copy workspace deps
npm run build        # Build TypeScript and renderer
npm start            # Build then start Electron app
npm run build:windows # Production Windows build (NSIS x64)
```

## Architecture

This is a monorepo using npm workspaces with three main components:

```
apps/desktop/        # Desktop Shell Agent (Electron)
  ├── main/          # Electron main process (business logic)
  ├── preload/       # Preload scripts (IPC bridge)
  └── renderer/     # React UI (Vite + React + Tailwind)

packages/
  ├── core/          # Core Engine Agent (email filtering, parsing, classification)
  └── db/           # Storage Agent (DuckDB schema, queries, migrations)
```

### Key Architectural Principles

- **Electron**: Renderer = UI only, Main process = ALL business logic
- **Communication**: Must use Electron IPC (no REST/GraphQL servers)
- **Database**: DuckDB is the ONLY database
- **ML/AI**: ONNX runtime is the ONLY inference engine (deterministic LightGBM classifier)
- **NO LLMs**: Classification must be deterministic and schema-bound

### Living Documentation

This project uses a mandatory documentation system in `/docs`:
- `/docs/architecture.md` – System design
- `/docs/setup.md` – Local/dev setup
- `/docs/features/` – Feature documentation
- `/docs/decisions/` – ADRs
- `/docs/flows/` – Business/data flows

When implementing features, document changes in the appropriate `/docs` location.

## Development Notes

- Development is on **Windows** (avoid Linux/macOS-specific commands like `ln -s`)
- No symlinks—use workspace references or build steps that work on Windows
- No formal test framework configured
- No linting/formatting tools (ESLint/Prettier) currently set up
