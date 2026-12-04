# Animation Audit & Improvement Plans (`weiguang-life`)

- **Audit Commit**: `7643914`
- **Stack**: React 18.3 + TypeScript + Vite 6 + Tailwind CSS v4 + `motion@14.14.0` + native CSS keyframes/transitions + Canvas 2D (`CinemaParticles`).
- **Product Personality**: Restrained warm editorial cinema (8-act story screening + calm walnut-charcoal utility copilot/ledger). High-frequency controls (search, filters, tabs, chat actions) must feel crisp and instantaneous (`100–220ms`); scene cuts should be responsive (`320–520ms`), never sluggish (`840–920ms`) or blur-stalled.
- **Target Budget**: **8ms per frame** (120Hz mobile phone inside Alipay WebView / Safari).

## Prioritized Findings Summary

| # | Severity | Category | Location | Finding | Plan | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **HIGH** | Performance (Inherited CSS Vars + rAF `setState`) | `src/App.tsx:866`, `src/components/CinemaScenes.tsx:137,3014`, `src/components/RollingNumber.tsx:50` | Root `--px`/`--py` & poster `--gx`/`--gy` mutated on `pointermove` trigger descendant style recalcs; `RollingNumber` calls React `setState` every rAF frame. | [001-eliminate-root-css-var-parallax-and-raf-setstate.md](./001-eliminate-root-css-var-parallax-and-raf-setstate.md) | DONE |
| 2 | **HIGH** | Easing, Duration & Full-Screen Blur | `src/engine/stageTransitions.ts:77-79,112-329`, `src/components/ReportDevelopingOverlay.tsx:55` | `ease-in`-heavy curves `[0.36, 0.04, 0.2, 1]` / `[0.45, 0.04, 0.22, 1]` delay cut start; dual `100dvh` `filter: blur(6px)` blows 8ms mobile budget; mandatory 4.9s darkroom stall. | [002-fix-stage-transition-easing-and-drop-fullscreen-blur.md](./002-fix-stage-transition-easing-and-drop-fullscreen-blur.md) | DONE |
| 3 | **HIGH** | Layout/Paint Transitions, Press Feedback & Hover Gating | `src/components/ReportDevelopingOverlay.tsx:155`, `src/components/CinemaScenes.tsx:2052,2705`, `src/index.css:470-508,1088,1267-1285,1424-1484` | `transition-[width]` & `transition-[height]` trigger layout; `.pressable` animates `box-shadow` (paint) at `180ms`; ungated `:hover` triggers sticky hover on mobile; reveal staggers take up to `810ms`. | [003-replace-layout-paint-transitions-and-gate-hover.md](./003-replace-layout-paint-transitions-and-gate-hover.md) | DONE |

## Missed Opportunities (Additive, max 4)
1. **Agent thinking skeleton**: Replace the plain static text line `"正在并行调用本地工具并推理…"` (`AgentCopilotPanel.tsx:575`) with a subtle, layout-matched card skeleton so replies arrive without vertical jump.
2. **Interactive action-card toggle confirmation**: When ticking a subscription inside the Agent Action Card, give immediate `scale(0.97)` press response and smooth checkmark confirmation synced bidirectionally with Scene 7.

## Recommended Execution Order
1. `001` (removes per-frame style recalc & React render thrash — zero dependencies)
2. `002` (fixes scene cut easing, cuts full-screen blur, tightens darkroom wait)
3. `003` (replaces layout/paint transitions, unifies `--ease-out` / `160ms` pressable tokens, gates mobile hover & reduced-motion)
