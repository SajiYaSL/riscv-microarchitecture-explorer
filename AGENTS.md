# AGENTS.md

## Commands

- Node >=22.12 + npm. Setup `npm ci`; dev server `npm run dev`.
- Lint/format: `npm run lint`, `npm run format` (or `npm run format:check`). Prettier config is `.prettierrc.json`.
- Unit: `npm test` (Vitest, `tests/**/*.test.ts`). Single file `npx vitest run tests/limits.test.ts`; single case add `-t "name"`.
- Typecheck + build: `npm run build` (`tsc -b && vite build`). `lint` and `format:check` are separate gates; build is the type gate.
- After building: `npm run check:bundle` (reads `dist/assets`, fails if initial JS >110 KB gzip).
- UI gate: `npm run check:ui` (rejects hex colors outside `tokens.css`/`themes.css`, text <12px, legacy selectors).
- E2E: `npx playwright install chromium firefox webkit`, then `npm run test:e2e` (`test:browser` is the same full suite). Workflow/a11y runs on all three; visual baselines are Chromium-only. Auto-starts Vite on `127.0.0.1:5176` and reuses a running local server. Single spec: `npx playwright test tests/e2e/workspace.spec.ts -g "name" --project=chromium`.
- Subsets: `npm run test:a11y`, `npm run test:visual`. Screenshots are Chromium-revision sensitive; update only after review with `npm run test:visual -- --update-snapshots`.
- CI order: `lint` -> `format:check` -> `check:ui` -> `test` -> `build` -> `check:bundle` -> Playwright. Match it before claiming done.

## Architecture

- `src/cpu/inorder/engine.ts` and `src/cpu/ooo/engine.ts` are independent engines; `src/cpu/` and `src/engine/` must not import React. `src/cpu/verification/compare.ts` checks both against the separate interpreter in `src/engine/simulator.ts`; engines must never consume interpreter results or traces.
- Snapshots are per-clock, copied, and read-only. History arrays use the copy-on-write `SnapshotArray` proxy (`src/engine/snapshotArray.ts`); do not mutate returned snapshots.
- `src/engine/limits.ts` (`SIMULATION_LIMITS`) is the source of truth for run budgets; keep prose in `docs/` and `README.md` in sync.
- State lives in `src/state/*Store.ts` via `createStore`. Persisted keys are `rvmx-*-v2` and must be validated on read (`validateWorkspace`, etc.). Static Vite/React app, hash routes, no backend.
- Styling: use tokens from `src/styles/tokens.css`/`themes.css`; `check:ui` enforces this over `src/**/*.{css,tsx}`.
- The CPU is a teaching RV32 subset. When model behavior changes, update `docs/IN_ORDER_CPU.md`, `docs/OUT_OF_ORDER_CPU.md`, and `docs/ARCHITECTURE.md`.

## Repo quirks

- Ignored/generated: `dist/`, `playwright-report/`, `test-results/`, `*.tsbuildinfo`. Do not hand-edit or commit them.
- README branch guidance is stale: UI v2 is already merged into `main` (original was `d86a0d6` on `main`, redesign on `redesign/ui-v2`).
- E2E baselines live in `tests/e2e/__screenshots__/<project>/`; shared page setup (`openWorkspace`, etc.) is in `tests/e2e/helpers.ts`.
- `npm run test:browser` is the full Playwright suite, despite the "smoke" name in `scripts/browser-smoke.mjs`. Do not run two Playwright commands concurrently; both bind port 5176. Firefox can crash when tests read `<option>` text or select immediately after onboarding, so avoid `allTextContents()` on options and wait for `.program-status` plus `settle()`.
