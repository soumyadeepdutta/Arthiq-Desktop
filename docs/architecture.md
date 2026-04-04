# Arthiq – Architecture Overview

## Application Type
- Desktop-only (Windows first)
- Electron-based
- Offline-first

## High-Level Flow

Email Provider
→ Email Connector
→ Filtering Engine
→ Deduplication
→ Transaction Parser
→ Feature Extraction
→ ONNX Classifier (LightGBM)
→ Category Suggestions
→ DuckDB
→ UI Analytics

**Data Flow Details:**
- emails_raw (immutable)
  → rule-based parsing
  → transactions
  → feature extraction
  → ONNX classifier
  → category suggestions (reversible)

## Key Decisions

- No backend server
- No cloud inference
- No external databases
- No shared state outside DuckDB
- Bundled ONNX classifier (LightGBM)
- No LLM runtime required
- No Python runtime in production
- Deterministic, offline-first ML

## Sync Strategy

- One-time bulk sync (user-selected range)
- Daily incremental sync
- Idempotent operations

## Data Model Philosophy

- emails_raw is IMMUTABLE
- transactions are DERIVED
- Any logic change triggers reprocessing

## Extensibility

- Core engine is platform-agnostic
- Future Finflow integration reuses core
- Mobile is view-only (future)


# Arthiq – Coding Guidelines

## Language
- TypeScript
- ES modules
- Node LTS

## File Structure Rules

- No circular dependencies
- Core logic must live in /packages/core
- Electron-specific code only in /apps/desktop

## Error Handling

- Never swallow errors
- Use explicit error types
- Log errors locally only

## Database Rules

- No raw SQL in UI
- All DB access via repository layer
- No implicit migrations

## Classifier Safety

- Validate classifier output against enums
- Reject unknown categories
- Log low-confidence classifications
- Classifier output is reversible
- Original transaction data never mutated
- Classifier can be re-run safely

## Testing Philosophy

- Deterministic logic preferred
- Mock classifier responses
- Never mock DuckDB behavior incorrectly
- Test feature extraction independently
- Verify ONNX model loading

## Forbidden Patterns

- Global mutable state
- Hard-coded paths
- Background network polling
