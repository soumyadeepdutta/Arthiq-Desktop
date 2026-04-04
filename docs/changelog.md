# Changelog

High-level change log. Link to detailed docs for each change.

---

## 2025-02-06

- **Interactive sync: "Another sync is already in progress"** – Sessions are now cleared when `session.run()` rejects (main process) and when the user leaves the Accounts screen without Commit/Discard (renderer calls cancel on unmount). Prevents stale sessions from blocking future interactive syncs.

---

## 2025-02-05

- **Living documentation adopted** – Project now uses `/docs` as the single source of truth. Cursor rules updated to require documentation updates whenever features, decisions, flows, or build/deploy behavior change. Docs structure aligned with the new rule: added [README.md](README.md), [architecture.md](architecture.md), [setup.md](setup.md), [features/](features/), [decisions/](decisions/), [flows/](flows/), and this changelog. Existing docs under `ai/`, `email/`, `ipc/` kept as-is.
