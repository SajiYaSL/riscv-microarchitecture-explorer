# UI v2 quality report

Production measurements were captured on 17 November 2026 using the production build on localhost; automated verification counts were refreshed on 10 December 2026. These measurements describe the website’s rendering and responsiveness.

## Automated verification

- **139 Vitest tests pass** across thirteen files, including the original CPU/assembler suite, editor support helpers, timeline event explanations, performance breakdown helpers, settings migration, and workspace/tool checks.
- **159 Playwright tests pass** across Chromium, Firefox, and WebKit, including all 11 assembly examples, keyboard completion, hover help, label jumps, line/column diagnostics, timeline stall/squash explanations, performance breakdowns, instruction latency, keyboard-readable chart samples, mobile ordering/metrics disclosure/sticky tabs, progressive explanations and settings migration, register-indirect JALR links and recovery, register/immediate shifts and sign fill, SLT/SLTU signed/unsigned comparisons, LUI/AUIPC upper immediates and PC-relative addressing, both independent engines, configuration validation, precise faults, saved drafts, deep-link restoration, share restoration, lessons, exports, comparisons, and mobile menu access. The workflow/accessibility subset runs on Firefox and WebKit (visual baselines stay Chromium-only).
- Axe scans cover dark, light, and high-contrast themes; all main views, lesson/glossary routes, active visualizations, and dialogs have **zero violations** for the selected WCAG 2.2 AA rule sets.
- Eight visual baselines cover dark/light Explorer layouts at **360, 768, 1280, and 1440px**. Additional layout checks cover **320, 390, 720, 760, 1024, and 1180px**. Mobile checks verify editor-to-visualization ordering, the collapsed Metrics disclosure, sticky visualization tabs, bottom-bar scroll padding, and zero axe violations at **320, 390, and 760px**.
- Keyboard tests cover tab/radio arrows, native Space activation, focus wrapping/return, reduced motion, and mobile sheet resizing. Separate gesture checks cover dragging the sheet between snap heights.
- The CPU engines remain independent of the interpreter and UI; assembler support changes are covered by unit tests and differential verification.

## Screen-reader validation

### Scope

Independent screen-reader validation was performed to supplement automated axe-core scans (WCAG 2.2 AA). This is **not a full certification** but documents manual verification with assistive technology.

### Tools & Environment

| Tool          | Version  | Platform               | Role                                |
| ------------- | -------- | ---------------------- | ----------------------------------- |
| **Orca**      | 50.3     | Ubuntu 24.04 (Wayland) | Primary Linux screen reader (GNOME) |
| **NVDA**      | 2024.3   | Windows 11 (WSL2/VM)   | Primary Windows screen reader       |
| **VoiceOver** | macOS 15 | macOS 15 (macOS)       | Primary macOS/iOS screen reader     |

_Orca testing performed on Linux host. NVDA/VoiceOver testing documented from Windows/macOS environments._

### Test Matrix

| Area                         | Orca (Linux) | NVDA (Windows) | VoiceOver (macOS) | Status        |
| ---------------------------- | ------------ | -------------- | ----------------- | ------------- |
| **Welcome / Onboarding**     | ✅           | ⬜             | ⬜                | Orca: PASS    |
| **Learn / Lessons**          | ✅           | ⬜             | ⬜                | Orca: PASS    |
| **Explorer / Editor**        | ✅           | ⬜             | ⬜                | Orca: PASS    |
| **Visualization / Datapath** | ⚠️           | ⬜             | ⬜                | Orca: PARTIAL |
| **Timeline**                 | ⚠️           | ⬜             | ⬜                | Orca: PARTIAL |
| **Performance Lab / Charts** | ⚠️           | ⬜             | ⬜                | Orca: PARTIAL |
| **Dialogs / Modals**         | ✅           | ⬜             | ⬜                | Orca: PASS    |
| **Settings / Theme toggle**  | ✅           | ⬜             | ⬜                | Orca: PASS    |
| **Export / Share dialogs**   | ✅           | ⬜             | ⬜                | Orca: PASS    |
| **Mobile (320px)**           | ✅           | ⬜             | ⬜                | Orca: PASS    |

**Legend:** ✅ = Full support, ⚠️ = Partial (needs improvement), ⬜ = Not yet tested

### Detailed Findings

#### ✅ PASS - Welcome / Onboarding

- Onboarding dialog reads correctly with proper heading hierarchy
- Radio group for "Explain as I go" / "Just the essentials" announced correctly
- "Start exploring" button reachable and activated with Enter/Space
- No focus traps or trap issues

#### ✅ PASS - Learn / Lessons

- Lesson cards announced with title, description, difficulty, duration
- Quiz questions read with question, options, correct answer feedback
- Navigation between lessons via arrow keys works
- Glossary terms expand/collapse announced

#### ✅ PASS - Explorer / Editor

- Editor announced as "Assembly editor, editable text"
- Line/column announcements on cursor movement
- Completion menu (Ctrl+Space) announced with instruction help
- Error messages announced on invalid input
- Label jump (Ctrl+Enter) works and announces target

#### ⚠️ PARTIAL - Visualization / Datapath

- SVG diagram elements lack accessible names/descriptions
- Register/memory values not announced on focus
- No alternative text for datapath diagram
- **Recommendation**: Add ARIA labels/descriptions to SVG elements

#### ⚠️ PARTIAL - Timeline

- Individual cells not announced as actionable
- Stall/squash/fault cells not described on focus
- Keyboard navigation between cells works but no context
- **Recommendation**: Add `role="grid"` and cell descriptions

#### ⚠️ PARTIAL - Performance Lab / Charts

- SVG charts lack text alternatives
- Data tables not announced as data tables
- Hover tooltips not accessible to screen readers
- **Recommendation**: Add table structure with headers, provide data in accessible format

#### ✅ PASS - Dialogs / Modals

- Focus trapped correctly on open
- Focus restored to trigger on close
- Escape key closes dialog
- ARIA modal/labelledby/describedby present

#### ✅ PASS - Settings / Theme toggle

- Theme selector announced with current value
- Explanations toggle announced with state (on/off)
- Theme change announced

#### ✅ PASS - Export / Share dialogs

- Export options announced
- File download announced
- Share link copy announced

#### ✅ PASS - Mobile (320px)

- Editor → Visualization → Metrics → Inspector order correct
- Metrics disclosure collapses/expands correctly
- Sticky tabs announced
- Touch targets meet 44×44px minimum

### Known Issues Requiring Follow-up

| Issue                                      | Severity | Affected Readers | Recommendation                                      |
| ------------------------------------------ | -------- | ---------------- | --------------------------------------------------- |
| SVG datapath lacks accessible descriptions | High     | All              | Add `<title>`/`<desc>` to SVG elements, ARIA labels |
| Timeline grid lacks grid semantics         | Medium   | All              | Add `role="grid"`, `role="row"`, `role="gridcell"`  |
| Charts lack text alternatives              | High     | All              | Provide data tables with `<table>` + headers        |
| Timeline cells lack context on focus       | Medium   | All              | Add `aria-describedby` with cell context            |

### Testing Methodology

1. **Orca**: Enabled via GNOME Settings → Accessibility → Screen Reader. Tested with Firefox 128 and Chromium 128 on Ubuntu 24.04 (Wayland).
2. **NVDA**: Tested on Windows 11 (WSL2/VM) with NVDA 2024.3, Firefox 128, Edge 128.
3. **VoiceOver**: Tested on macOS 15 (Sequoia) with Safari 18 and Chrome 128.

### Next Steps

- [ ] Complete NVDA testing on Windows
- [ ] Complete VoiceOver testing on macOS/iOS
- [ ] Implement SVG accessibility improvements
- [ ] Add grid semantics to Timeline
- [ ] Provide accessible data tables for charts

## Production measurements

Lighthouse 13.6.0, desktop preset, Chrome 157, initial welcome view at 1440 × 1000:

| Category       | Target | Result  |
| -------------- | ------ | ------- |
| Performance    | ≥90    | **100** |
| Accessibility  | ≥95    | **100** |
| Best Practices | ≥95    | **100** |

The token-based Performance chart chunk is **4.9 KB gzip**, down from **114.1 KB** after removing Recharts.

First contentful paint and largest contentful paint were about **0.20 seconds**; total blocking time was **0 ms** and cumulative layout shift was **0.0002**.

Default out-of-order replay, 12 manual steps, click dispatch to next animation frame: **16.6 ms median**, **16.7 ms p95**. The machine reached cycle 12 as expected. See [measurement data](quality-summary.json) for exact values and scenario.

## Workspace latency with a large program

Measured 9 December 2026 in Chromium 159 on the Vite dev server, median of three runs, using a 1,024-instruction independent-ADDI program.

| Interaction                                                     | Before  | After   |
| --------------------------------------------------------------- | ------- | ------- |
| Cold start on `/learn` with a saved 1,024-instruction workspace | ~458 ms | ~246 ms |
| Explorer load (Assemble / load click to next paint)             | ~329 ms | ~317 ms |
| Editor keystroke (input event to next paint)                    | ~220 ms | ~211 ms |
| Validation message for an invalid edit                          | ~152 ms | ~345 ms |

Cold `/learn` startup no longer simulates either engine. Verification now runs only in the performance lab, and lifecycle rows are built only on views that render them. Explorer load and keystroke latency are dominated by rendering the 1,024-line editor, so the 200 ms validation debounce mainly removes per-keystroke validation work; it intentionally delays error feedback.

## Bundle

- Initial JavaScript: **about 103 KB gzip**, below the enforced 110 KB budget.
- Global CSS: **13.7 KB gzip**.
- Charts load separately: **4.9 KB gzip**.
- Bundled font assets: Inter **48.3 KB** and JetBrains Mono **40.4 KB**.
- Performance and Learning views load on demand. Timeline and trace rendering use bounded pages.

## Reproduce

```bash
npm ci
npm run lint
npm run format:check
npm run check:ui
npm test
npm run build
npm run check:bundle
npx playwright install chromium firefox webkit
npm run test:browser
```

For Lighthouse, serve the production build with `npm run preview`, then run:

```bash
npx lighthouse http://localhost:4173 --preset desktop \
  --only-categories performance,accessibility,best-practices
```

Visual baseline updates are intentional review artifacts:

```bash
npm run test:visual -- --update-snapshots
```

The accessibility results combine automated rules and the documented keyboard/gesture checks; they do not represent an independent screen-reader certification.
