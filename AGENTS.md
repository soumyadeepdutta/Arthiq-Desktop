# Arthiq – Agent Responsibilities

This project is split into clear responsibility boundaries.

## Core Principles (NON-NEGOTIABLE)

- All user data stays LOCAL
- No cloud APIs except: Gmail / Outlook email fetching
- No telemetry, analytics, or tracking
- No paid services
- No background network calls without user consent

## Architecture Rules

- Electron app with:
  - Renderer = UI only
  - Main process = ALL business logic
- Communication MUST use Electron IPC
- DO NOT introduce:
  - Express / NestJS / Fastify
  - REST or GraphQL servers
  - WebSockets
- DuckDB is the ONLY database
- ONNX runtime is the ONLY inference engine
- Bundled LightGBM classifier (no external model downloads)

## Classifier Rules

- Classification is used ONLY for:
  - Transaction categorization
  - Merchant normalization
- Classifier must NEVER:
  - Invent data
  - Change amounts or dates
- Classifier outputs MUST be deterministic and schema-bound
- NO LLM usage without explicit approval
- NO Python runtime in production app
- ONLY ONNX-based inference for categorization
- Deterministic, explainable ML only

## Email Rules

- Email access is READ-ONLY
- OAuth via system browser only
- Tokens stored using OS keychain
- IMAP is fallback only

## Coding Style

- TypeScript preferred
- Explicit types over inference
- Small, composable modules
- No "magic" behavior
- Favor pure functions in core logic

---

## Agent Responsibilities

### 1. Desktop Shell Agent (Electron)

Responsibilities:
- Window lifecycle
- IPC wiring
- App startup / shutdown
- System tray (future)

Must NOT:
- Parse emails
- Run classifier logic
- Touch DuckDB directly

### 2. Core Engine Agent

Responsibilities:
- Email filtering
- Deduplication
- Transaction parsing
- Reprocessing logic

Must NOT:
- Know about Electron
- Access UI state
- Perform network calls directly

### 3. Storage Agent

Responsibilities:
- DuckDB schema
- Migrations
- Queries
- Transactions

Must NOT:
- Parse emails
- Handle UI

---

## Living Documentation (MANDATORY)

This project uses a **living documentation system** in `/docs` as the **single source of truth**.

### Structure

- `/docs/README.md` – High-level project overview
- `/docs/architecture.md` – System architecture and design decisions
- `/docs/features/` – Feature-wise documentation
- `/docs/decisions/` – Architectural and product decisions (ADRs)
- `/docs/flows/` – Business and data flows
- `/docs/setup.md` – Local/dev/prod setup instructions
- `/docs/changelog.md` – High-level change log

### When to Update Documentation

You MUST update or create documentation in `/docs` when:
1. A new feature is implemented
2. An existing feature is modified or refactored
3. A new architectural decision is made
4. A previous decision is changed or deprecated
5. Data models, schemas, APIs, or flows change
6. Deployment, build, or environment behavior changes

### Documentation Rules

- All documentation must be written in Markdown
- Be clear, explicit, structured, and opinionated (record *why* decisions were made)
- Never assume context outside `/docs`

### Where to Document

- **New feature** → Create or update `/docs/features/<feature-name>.md`
- **Architectural/technical decision** → Create `/docs/decisions/ADR-<number>-<short-title>.md`
- **Data or flow change** → Create or update `/docs/flows/<flow-name>.md`
- **High-level change** → Always update `/docs/changelog.md`

**Critical rule:** If code is written or modified without updating `/docs` where applicable, the work is **incomplete**.

---

## Development Environment

- Development is on **Windows**. Do NOT use Linux/macOS-only commands (e.g. `ln -s`, `&&` in shell scripts that run in PowerShell, or bash-specific syntax).
- Do NOT create symlinks. Use workspace references, path mappings, or copy/build steps that work on Windows instead.

## Rule

Each agent communicates ONLY through defined interfaces.
