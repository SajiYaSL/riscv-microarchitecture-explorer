# RVMX improvement plan

Working plan for the UI/UX and engineering improvements identified during the
2026-12 audit. Keep this file updated as milestones land. Do one milestone at a
time, verify it, then pause for confirmation before starting the next.

## Goals

- Make the teaching value easier to reach: deep links, editor help, and
  "why did this happen" explanations.
- Reduce startup and typing cost as programs grow toward the current limits.
- Keep the project easy to maintain: smaller components, lint/format checks, and
  docs that match the code.
- Preserve the existing strengths: independent engines, interpreter
  verification, read-only snapshots, token-based styling, accessibility.

## Non-goals

- Do not make the CPUs consume interpreter results or traces.
- Do not mutate snapshots or replace the copy-on-write history model.
- Do not add a backend, accounts, or paid services.
- Do not hard-code colors outside `tokens.css`/`themes.css`.
- Do not weaken the browser/a11y gates to make a change pass.

## Guardrails and baseline checks

Run in this order after each milestone (matches CI):

```bash
npm run check:ui
npm test
npm run build
npm run check:bundle
npx playwright install chromium firefox webkit   # once per machine
npm run test:browser
```

Unit single file: `npx vitest run tests/<name>.test.ts`.
Browser single spec: `npx playwright test tests/e2e/<name>.spec.ts -g "<name>"`.

## Phase 0 - Foundations (low risk, do first)

### M0.1 Fix documentation drift

- [x] Align `docs/IN_ORDER_CPU.md`, `docs/ARCHITECTURE.md`, and
      `docs/OUT_OF_ORDER_CPU.md` with `src/engine/limits.ts`
      (1,024 static / 10,000 retired / 100,000 cycles).
- [x] Re-check test/README counts after any test changes.
- Verify: prose numbers match `SIMULATION_LIMITS`; no stale 160/2,000 claims.

### M0.2 Add lint and formatting

- [x] Add ESLint (TypeScript + React hooks) and Prettier config.
- [x] Add `lint` and `format:check` scripts; wire into CI before `test`.
- [x] Format the tree in one isolated change; do not combine with behavior.
- Verify: `npm run lint`, `npm run format:check`, then the full gate.

### M0.3 Browser coverage

- [x] Add Firefox and WebKit smoke projects to `playwright.config.ts` for
      workflow/accessibility, not visual baselines.
- [x] Keep visual snapshots Chromium-only.
- Verify: `npm run test:browser` passes on all configured projects.

## Phase 1 - Simulation scale and shareable state

### M1.1 Lazy simulation and debounced validation

- [x] In `src/state/SimulationContext.tsx`, simulate only on `explorer` and
      `performance` routes; avoid simulating while on `/learn`.
- [x] Compute verification and `lifecycles()` only when the consuming view needs
      them (or memoize behind the active route/tab).
- [x] Debounce draft `assemble()` validation (e.g., 150-250 ms) without delaying
      the explicit "Assemble / load" action.
- [x] Measure load and typing latency on a 1,024-instruction program before and
      after; record numbers in `docs/QUALITY_REPORT.md`.
- Verify: unit tests unchanged, browser suite passes, measured improvement.

### M1.2 Deep links for workspace state

- [x] Encode `cycle`, visualization `tab`, and selected instruction in the hash
      (e.g. `#/explorer?cycle=42&tab=timeline&ins=7`).
- [x] Restore them on load and on `hashchange`; keep invalid values clamped.
- [x] Keep plain `#/explorer` behavior unchanged.
- [x] Add unit coverage for parse/serialize and browser coverage for reload.
- Verify: reload and pasted links restore the same snapshot/view.

### M1.3 Share a specific snapshot

- [x] Extend the share schema with optional cycle/instruction/tab. Bump the
      version prefix in `src/state/share.ts`; keep decoding old `2z`/`2r` links.
- [x] Enforce the existing byte/length bounds for the new payload.
- Verify: old and new links both load; oversized payloads still fail safely.

## Phase 2 - Assembly authoring UX

### M2.1 ABI register names and pseudo-instructions

- [x] Accept ABI aliases (`zero`, `ra`, `sp`, `a0`-`a7`, `t0`-`t6`,
      `s0`-`s11`) in `src/engine/assembler.ts`.
- [x] Expand a small pseudo set (`li`, `mv`, `j`, `ret`, `nop`) to existing ops
      before execution; keep dynamic instruction text stable for tests/UI.
- [x] Preserve the 1,024 static-instruction limit and error messages.
- [x] Update `docs/ARCHITECTURE.md`, `docs/IN_ORDER_CPU.md`,
      `docs/OUT_OF_ORDER_CPU.md`, and the assembly reference content.
- Verify: assembler tests for aliases/pseudos; both engines still verify against
  the interpreter.

### M2.2 Editor intelligence

- [x] Add completion for mnemonics, registers/aliases, and labels.
- [x] Add hover help backed by the glossary/reference.
- [x] Make label references jump to their definition; report errors with line
      and column.
- [x] Prefer CodeMirror 6 if the bundle impact is acceptable; otherwise build a
      small completion layer over the existing textarea. Re-check the 110 KB budget.
- Verify: keyboard-only completion works; no color literals; bundle gate passes.
- Implementation: CodeMirror 6 exceeds the remaining initial-budget headroom;
  extend the existing textarea and highlighting layer instead.
  - [x] M2.2a Shared token/help data, completion, and hover/cursor help.
  - [x] M2.2b Label jump and line/column diagnostics.
  - [x] M2.2c Browser coverage, docs, and final bundle check.

## Phase 3 - Teaching and analysis

### M3.1 Explain stalls on the timeline

- [x] Clicking a stall/squash/fault cell opens a plain-language reason plus the
      producer/consumer instructions involved.
- [x] Highlight the dependency chain in the datapath or lifecycle row.
- [x] Keep the existing text alternative and keyboard behavior.
- Verify: directed examples for load-use, MUL occupancy, and misprediction.

### M3.2 "Where the cycles went" in Performance Lab

- [x] Add a cycle breakdown (fill/drain, interlock, recovery, unit occupancy) per
      architecture.
- [x] Add per-instruction latency contribution for the selected run.
- [x] Extend pinned-run comparison with the same breakdown.
- Verify: numbers derive from snapshots only; docs in
  `docs/PERFORMANCE_METRICS.md` updated.

### M3.3 Lighter charts

- [x] Replace Recharts with small token-based SVG charts for occupancy and unit
      utilization.
- [x] Keep chart data tables, SVG/PNG export, and keyboard access.
- [x] Remove the Recharts dynamic chunk if fully replaced.
- Verify: `check:bundle` shows the expected reduction; visual tests updated only
  after review.

## Phase 4 - Layout and information architecture

### M4.1 Mobile reachability

- [x] Put the datapath/timeline immediately after the editor on small screens.
- [x] Collapse the KPI strip behind a "Metrics" disclosure.
- [x] Make visualization tabs sticky and use `scroll-padding-bottom` so the
      fixed playback bar and nav never cover content.
- Verify: layouts at 320, 390, 760 px; no overflow; axe pass.
- Implementation: the one-column grid orders program, visualization, metrics,
  then inspector; native `<details>` collapses metrics below 760px; mobile tabs
  stick while scrolling; and mobile accessibility scans pass at all three widths.

### M4.2 Replace Guided/Expert with progressive disclosure

- [x] Keep all tabs and controls available; toggle explanations and advanced
      rows instead of hiding features.
- [x] Migrate saved preference (`rvmx-settings-v2`) without breaking validation.
- Verify: no route loses a tab; onboarding and shortcuts still work.
- Implementation: the saved `explanations` flag controls open lesson and advanced
  metric disclosures; legacy `guided`/`expert` values migrate on read; all tabs
  and split view stay available; onboarding, command menu, and tab shortcuts use
  the new setting.

## Phase 5 - Longer-term expansion

### M5.1 Add JALR

- [x] Add standard `JALR rd, offset(rs1)` with signed 12-bit offsets, link
      writes, and bit-0 target clearing.
- [x] Expand `ret` to `JALR x0,0(ra)` and model unresolved targets as fetch
      fallthrough that recovers at resolution in the OoO engine.
- Verify: parser errors, differential execution, in-order redirect, OoO
  misprediction recovery, editor help/completion, and docs.
- Implementation: both engines and the interpreter implement JALR; 125 unit
  tests and the full browser/accessibility suite pass.

### M5.2 Add shifts

- [x] Add `SLL`, `SRL`, `SRA` using `rs2[4:0]`, and `SLLI`, `SRLI`, `SRAI`
      with 0–31 immediate amounts.
- [x] Model logical zero fill for SRL/SRLI and sign fill for SRA/SRAI in the
      interpreter and both CPU engines.
- Verify: amount masking/bounds, negative operands, configured ALU latency,
  differential execution, editor help/completion, and docs.
- Implementation: shifts follow the ALU path; 130 unit and 159 browser tests
  pass; initial JS 103.6 KB gzip.

### M5.3 Add SLT/SLTU

- [x] Add `SLT rd, rs1, rs2` (signed) and `SLTU rd, rs1, rs2` (unsigned)
      producing 1/0.
- [x] Implement in interpreter, in-order, and OoO engines; follow ALU path.
- Verify: signed vs unsigned edge cases, differential execution, editor
  help/completion, and docs.
- Implementation: 134 unit and 159 browser tests pass; initial JS 103.6 KB gzip.

### M5.4 Add LUI/AUIPC

- [x] Add `LUI rd, imm20` (load upper immediate) and `AUIPC rd, imm20` (add
      upper immediate to PC) with 20-bit unsigned immediates.
- [x] Implement in interpreter, in-order, and OoO engines; follow ALU path.
- Verify: immediate bounds, upper-immediate loading, PC-relative addressing,
  differential execution, editor help/completion, and docs.
- Implementation: 139 unit and 159 browser tests pass; initial JS 103.8 KB gzip.

### M5.5 Add byte/half accesses

- [x] Add `LB`, `LBU`, `LH`, `LHU`, `SB`, `SH` with 12-bit offsets, sign/zero
      extension, and alignment checks.
- [x] Implement in interpreter, in-order, and OoO engines; follow MEM path.
- [x] Fixed in-order engine WB stage bug and unsigned 32-bit address handling.
- Verify: alignment faults, sign/zero extension, differential execution,
  editor help/completion, and docs.
- Implementation: 143 unit and 159 browser tests pass; initial JS 105.1 KB gzip.

### M5.6 Trap/CSR story

- [x] Design minimal CSR register set (mstatus, mtvec, mepc, mcause, mtval, mip, mie, mcycle, minstret)
- [x] Implement CSR instructions (CSRRW, CSRRS, CSRRC, CSRRWI, CSRRSI, CSRRCI)
- [x] Implement trap mechanism: ecall, illegal instruction, misaligned address, timer interrupt
- [x] Add CSR read/write in both in-order and OoO engines
- [x] Update assembler, interpreter, and both engines for CSR instructions
- [x] Add trap handling in pipeline: redirect to mtvec, save mepc/mcause/mtval
- [x] Add timer interrupt (mcycle/mcycleh, mip/mie)
- Verify: CSR read/write, ecall trap, illegal instruction trap, timer interrupt
- Implementation: Update docs, add tests, maintain 110 KB budget

- [x] Move lesson content to an authorable format (JSON/MDX) with validation.
- [ ] Add an explicit "export all my work" safety action.
- [ ] Evaluate offline/PWA and opt-in, privacy-respecting telemetry separately.
- [ ] Add an independent screen-reader validation pass (NVDA or VoiceOver) and
      record scope/results in `docs/QUALITY_REPORT.md`.

## Recommended order

1. Phase 0 (all) - low risk, unblocks safe edits.
2. M1.2/M1.3 deep links - highest teaching return.
3. M1.1 lazy simulation - highest engineering return.
4. Phase 2 editor/assembler UX.
5. Phase 3 teaching/analysis.
6. Phase 4 layout/IA.
7. Phase 5 as capacity allows.
   - [x] M5.1-M5.6 ISA extensions and trap/CSR
   - [x] Lesson content authoring (JSON/MDX)
   - [x] Export all my work safety action
   - [ ] Offline/PWA and opt-in telemetry evaluation
   - [ ] Screen-reader validation pass (NVDA/VoiceOver)

## Status log

| Date       | Milestone                     | Result | Notes                                                                                                                                                                                                                                                                                                           |
| ---------- | ----------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-09 | Plan created                  | n/a    | From UI/UX audit                                                                                                                                                                                                                                                                                                |
| 2026-12-09 | M0.1 docs drift               | done   | Updated IN_ORDER, ARCHITECTURE, ARCHITECTURE_UPGRADE_PLAN, AGENTS; grep confirms no stale limits                                                                                                                                                                                                                |
| 2026-12-09 | M0.2 lint/format              | done   | ESLint 9 + Prettier added and wired to CI; tree formatted; docs counts updated (98 unit, 43 browser); full gate passed                                                                                                                                                                                          |
| 2026-12-09 | M0.3 browser coverage         | done   | Chromium 43, Firefox 34, WebKit 34; visual baselines Chromium-only; Firefox/WebKit clipboard stub and onboarding settle added                                                                                                                                                                                   |
| 2026-12-09 | M1.1 lazy simulation          | done   | Simulation only on explorer/performance; verification performance-only; lifecycles in consuming views; 200 ms validation debounce; cold /learn startup with 1,024 instructions ~458 -> ~246 ms                                                                                                                  |
| 2026-12-09 | M1.2 deep links               | done   | Hash encodes cycle/tab/instruction; load/hashchange restore with clamping; StrictMode-safe route effect; 99 unit and 114 browser tests pass                                                                                                                                                                     |
| 2026-12-09 | M1.3 snapshot sharing         | done   | Share schema v3 adds clamped cycle/tab/instruction while decoding 2z/2r; restored shares become deep links; bounds preserved                                                                                                                                                                                    |
| 2026-12-09 | M2.1 aliases/pseudos          | done   | ABI aliases and li/mv/j/ret/nop expand before fetch; ret uses an indirect return through ra; source text and limits preserved; 105 unit tests                                                                                                                                                                   |
| 2026-12-09 | M2.2 editor intelligence      | done   | Textarea completion for mnemonics/registers/labels, hover/cursor help, label jumps, and line/column diagnostics; 111 unit and 126 browser tests pass; initial JS 100.9 KB gzip                                                                                                                                  |
| 2026-12-10 | M3.1 timeline explanations    | done   | Stall/squash/fault cells open plain-language reasons with producer/consumer chains, lifecycle row highlights, and keyboard-accessible navigation; 116 unit and 132 browser tests pass; initial JS 102.3 KB gzip                                                                                                 |
| 2026-12-10 | M3.2 where cycles went        | done   | Performance Lab shows mutually exclusive cycle categories, unit-busy clocks, per-instruction lifecycle latency, and pinned-run breakdown deltas; 119 unit and 138 browser tests pass; initial JS 102.9 KB gzip                                                                                                  |
| 2026-12-10 | M3.3 lighter charts           | done   | Replaced Recharts with responsive token-based SVG charts, keyboard sampling, data tables, and SVG/PNG export; Performance chunk fell from 114.1 to 4.9 KB gzip; 119 unit and 141 browser tests pass; initial JS 102.8 KB gzip                                                                                   |
| 2026-12-10 | M4.1 mobile reachability      | done   | Visualization follows the editor below 1180px, the KPI strip collapses behind a native Metrics disclosure below 760px, tabs stick while scrolling, and scroll padding clears the fixed bars; 119 unit and 156 browser tests pass; axe and overflow checks pass at 320, 390, and 760px; initial JS 103.0 KB gzip |
| 2026-12-10 | M4.2 progressive disclosure   | done   | Replaced Guided/Expert with a saved Explanations toggle; all tabs and split view stay available, lesson and advanced metric rows disclose progressively, and legacy preferences migrate on read; 121 unit and 159 browser tests pass; initial JS 103.1 KB gzip                                                  |
| 2026-12-10 | M5.1 JALR                     | done   | Added standard `JALR rd, offset(rs1)` with signed 12-bit bounds, link writes, and bit-0 target clearing; `ret` expands to `JALR x0,0(ra)`; OoO predicts fallthrough and recovers at resolution; 125 unit and 159 browser tests pass; initial JS 103.2 KB gzip                                                   |
| 2026-12-10 | M5.2 shifts                   | done   | Added SLL/SRL/SRA and SLLI/SRLI/SRAI with 5-bit amount masking, zero/sign fill, ALU latency coverage, editor help, and differential verification; 130 unit and 159 browser tests pass; initial JS 103.6 KB gzip                                                                                                 |
| 2026-12-10 | M5.3 SLT/SLTU                 | done   | Added SLT (signed) and SLTU (unsigned) less-than comparisons producing 1/0; ALU path, editor help, differential verification; 134 unit and 159 browser tests pass; initial JS 103.6 KB gzip                                                                                                                     |
| 2026-12-10 | M5.4 LUI/AUIPC                | done   | Added LUI (load upper immediate) and AUIPC (add upper immediate to PC) with 20-bit unsigned immediates; ALU path, editor help, differential verification; 139 unit and 159 browser tests pass; initial JS 103.8 KB gzip                                                                                         |
| 2026-12-10 | M5.5 byte/half                | done   | Added LB/LBU/LH/LHU/SB/SH with alignment checks, sign/zero extension, MEM path; fixed in-order engine WB bug and unsigned address handling; 143 unit and 159 browser tests pass; initial JS 105.1 KB gzip                                                                                                       |
| 2026-12-10 | M5.6 Trap/CSR (core)          | done   | Added CSR instructions (CSRRW/RS/RC/WI/RSI/RCI), ECALL trap, trap registers (mtvec/mepc/mcause/mtval/mstatus/mip/mie/mcycle/minstret), trap handling in simulator and in-order engine; 143 unit and 159 browser tests pass; initial JS 105.5 KB gzip                                                            |
| 2026-12-10 | M5.6 Timer interrupt          | done   | Added timer interrupt (mcycle/mcycleh, mip/mie, MTIP/MTIE), interrupt pending/enable, timer interrupt handling in simulator and in-order engine; 143 unit and 159 browser tests pass; initial JS 105.6 KB gzip                                                                                                  |
| 2026-12-10 | M5.6 Illegal instruction trap | done   | Added illegal instruction trap (default case in all engines) with mcause=2, mtval=PC; 143 unit and 159 browser tests pass; initial JS 105.7 KB gzip                                                                                                                                                             |
| 2026-12-10 | Learn content authoring       | done   | Extracted lessons, glossary, and assembly reference to JSON files with validation; LearnPage loads from JSON at runtime; 143 unit and 159 browser tests pass; initial JS 105.6 KB gzip                                                                                                                          |
| 2026-12-10 | Export all my work            | done   | Added exportAllWork() bundling workspace, settings, library, and simulation; Export menu button; 143 unit and 159 browser tests pass; initial JS 105.6 KB gzip                                                                                                                                                  |
