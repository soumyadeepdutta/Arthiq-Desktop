# Arthiq – Documentation

High-level project overview and single source of truth for the Arthiq codebase.

## What is Arthiq?

Arthiq is a **privacy-first, local-only desktop expense analyzer**. It fetches email from Gmail/Outlook, parses transactions, classifies them with an ONNX-based LightGBM model, and stores everything in DuckDB—all on your machine.

## Entry points

| Topic | Location |
|-------|----------|
| **Architecture** | [architecture.md](architecture.md) – system design, data flow, key decisions |
| **Setup** | [setup.md](setup.md) – local/dev/prod setup, env, run |
| **Features** | [features/](features/) – feature-wise documentation |
| **Decisions** | [decisions/](decisions/) – ADRs (Architectural Decision Records) |
| **Flows** | [flows/](flows/) – business and data flows |
| **Changelog** | [changelog.md](changelog.md) – high-level change log |

## Other docs

- [ai/](ai/) – feature extraction, AI prompts
- [email/](email/) – email filtering
- [ipc/](ipc/) – IPC contract (main ↔ renderer)

## Goal of this folder

A new developer or AI assistant should be able to:

- Understand the system from `/docs` alone
- Continue development safely
- Avoid repeating past mistakes

Treat `/docs` as the single source of truth. When anything in the system changes (features, decisions, flows, build, deploy), update the relevant doc.
