# 002 — Fix Stage Transition Easing & Drop Full-Screen `filter: blur()`

- **Status**: DONE
- **Commit**: `7643914`
- **Severity**: HIGH
- **Category**: Easing & Duration / Performance
- **Estimated scope**: 2 files (`src/engine/stageTransitions.ts`, `src/components/ReportDevelopingOverlay.tsx`)

## Problem

1. **`ease-in`-heavy curves and sluggish durations on scene cuts** (`src/engine/stageTransitions.ts:77-79, 201-246`):
```ts
const EASE_SILK: [number, number, number, number] = [0.36, 0.04, 0.2, 1];
const EASE_EDITORIAL: [number, number, number, number] = [0.45, 0.04, 0.22, 1];
const EASE_EXIT: [number, number, number, number] = [0.4, 0.05, 0.24, 1];
```
Control point `y1 = 0.04` starts very slowly (classic `ease-in` lag right when the user clicks/swipes) and runs `0.84s–0.92s` per scene cut.

2. **Full-screen `100dvh` dual-layer `filter: blur(6px)` during every transition** (`src/engine/stageTransitions.ts:112, 134, 145, 165, 178, 263-329`):
Both entering and exiting full-viewport layers animate `filter: blur(2.5px..6px)` simultaneously, which drops frames on mobile Safari / Alipay WebView under the 8ms 120Hz frame budget.

3. **Forced 4.9-second wait in darkroom overlay** (`src/components/ReportDevelopingOverlay.tsx:53-55`):
```ts
const t1 = window.setTimeout(() => setStageIdx(1), 1150);
const t2 = window.setTimeout(() => setStageIdx(2), 2450);
const t3 = window.setTimeout(() => setMinRitualDone(true), 4900);
```
Even though local analysis finishes in `<10ms`, users and judges are artificially stalled for 4.9 seconds before the primary CTA enters ready state.

## Target

1. Replace easing curves in `src/engine/stageTransitions.ts` with Emil Kowalski's exact curves from `AUDIT.md`:
```ts
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
const EASE_DRAWER: [number, number, number, number] = [0.32, 0.72, 0, 1];
```
2. Tighten enter durations to `0.42s–0.52s` and asymmetric exit durations to `0.28s–0.36s` so rapid scene switching is crisp and interruptible.
3. Remove ALL `filter: blur(...)` properties from `STAGE_SCENE_VARIANTS` (use pure compositor `transform`, `opacity`, and `clipPath` only).
4. Tighten darkroom ritual timers in `src/components/ReportDevelopingOverlay.tsx` to `450ms` / `950ms` / `1650ms` so the ceremony feels alive and immediate without stalling evaluation.

## Repo conventions to follow

- `src/index.css:20,22` already defines `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` and `--ease-curtain: cubic-bezier(0.32, 0.72, 0, 1)`. Align `stageTransitions.ts` to the exact same curves.

## Steps

1. In `src/engine/stageTransitions.ts`: swap `EASE_SILK`/`EASE_EDITORIAL`/`EASE_EXIT` to `EASE_OUT = [0.23, 1, 0.32, 1]` and `EASE_DRAWER = [0.32, 0.72, 0, 1]`. Remove `filter` from `BASE_REST`, `initial`, and `exit`. Update enter durations to `0.42–0.52` and exit durations to `0.28–0.36`.
2. In `src/App.tsx`: update `stageTxTimerRef` fallback reset from `900ms` to `560ms` to match the snappier cut timing.
3. In `src/components/ReportDevelopingOverlay.tsx`: update ritual step timeouts to `450ms` / `950ms` / `1650ms`.

## Boundaries

- Preserve all 7 `StageTxKind` geometries (`portal`, `stack`, `pan`, `glow`, `iris`, `sheet`, `finale`) and `reduced` fallback behavior.
- Do NOT change `resolveStageTxKind` exports.

## Verification

- **Mechanical**: `npm run build && npm test`.
- **Feel check**: Rapidly click story tabs `1 → 4 → 8 → 2`; verify cuts respond immediately on click with zero sluggish lead-in and zero double-exposure blur flicker; verify `prefers-reduced-motion: reduce` uses crisp `opacity` crossfade (`0.2s`).
- **Done when**: Zero `filter: 'blur(` occurrences in `src/engine/stageTransitions.ts` and all enter curves start with `[0.23, 1, ...]` or `[0.32, 0.72, ...]`.
