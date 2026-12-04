# 003 — Replace Layout/Paint Transitions, Tighten Press Feedback & Gate Mobile Hover

- **Status**: DONE
- **Commit**: `7643914`
- **Severity**: HIGH
- **Category**: Performance / Physicality & Accessibility
- **Estimated scope**: 3 files (`src/index.css`, `src/components/ReportDevelopingOverlay.tsx`, `src/components/CinemaScenes.tsx`)

## Problem

1. **Layout-triggering `width` / `height` transitions**:
   - `src/components/ReportDevelopingOverlay.tsx:155`: `transition-[width] duration-700 ease-out`
   - `src/components/CinemaScenes.tsx:2705`: `transition-[width] duration-500`
   - `src/components/CinemaScenes.tsx:2052`: `transition-[height,background-color] duration-300`
2. **Paint-triggering `box-shadow` transition + off-budget press feedback** (`src/index.css:1267-1285`):
```css
.pressable {
  transition:
    transform 180ms var(--ease-cinema),
    background-color 220ms ease,
    border-color 220ms ease,
    color 220ms ease,
    box-shadow 220ms ease,
    opacity 200ms ease;
}
.pressable:active { transform: scale(0.972); }
```
3. **Ungated `:hover` rules on touch devices** (`src/index.css:1088`):
`.cinema-glass-card:hover` fires sticky hover states on mobile tap.
4. **Over-long section reveal stagger (`540ms + 270ms = 810ms`)** (`src/index.css:470-508`):
Delays readability after every scene cut.

## Target

1. Progress & category bars use full-width container + `origin-left` + `transform: scaleX(ratio)` with `transition: transform 300ms var(--ease-out)`. Zero `transition-[width]` or `transition-[height]`.
2. `.pressable` uses exact `AUDIT.md` press physics:
```css
.pressable {
  transition:
    transform 160ms var(--ease-out),
    background-color 180ms ease,
    border-color 180ms ease,
    color 180ms ease,
    opacity 160ms ease;
}
.pressable:active {
  transform: scale(0.97);
}
```
3. Gate `.cinema-glass-card:hover` and desktop hover transforms behind `@media (hover: hover) and (pointer: fine)`.
4. Tighten `.stage-motion-enter .stage-reveal-1..4` to crisp `30–50ms` stagger (`20ms / 65ms / 110ms / 155ms`, `280ms–340ms var(--ease-out)`), matching Emil Kowalski's `30–80ms` stagger budget.
5. Expand `@media (prefers-reduced-motion: reduce)` to cover `.drawer-panel`, `.toast-pill`, `.pressable`, `.poster-3d-card`, `.holo-foil-sheen`, and `.holo-specular-glare` (dropping positional movement while retaining `opacity 180ms ease` comprehension feedback).

## Repo conventions to follow

- Existing tokens in `src/index.css:20-22`: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--ease-curtain: cubic-bezier(0.32, 0.72, 0, 1)`. Add `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);` alias.

## Steps

1. Update `src/components/ReportDevelopingOverlay.tsx:155`: render bar with `w-full origin-left transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]` and `style={{ transform: \`scaleX(${progressPct / 100})\` }}`.
2. Update `src/components/CinemaScenes.tsx:2705`: render category fill with `w-full origin-left transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]` and `style={{ transform: \`scaleX(${Math.max(0.04, Math.min(1, cat.pct / 100))})\` }}`.
3. Update `src/components/CinemaScenes.tsx:2052`: replace `transition-[height,background-color]` with `transition-colors duration-200`.
4. Update `src/index.css`: fix `.pressable`, gate `.cinema-glass-card:hover`, tighten `.stage-reveal-1..4`, remove `box-shadow` transition on `.gold-cta-btn:hover`, unify drawer/toast curves to `--ease-drawer` / `--ease-out`, and expand `prefers-reduced-motion` cleanly.

## Boundaries

- Do NOT introduce `transition: all` or `transition-all` anywhere.
- Keep `prefers-reduced-motion` retaining opacity transitions (never zero feedback).

## Verification

- **Mechanical**: `npm run build && npm test`; grep confirms zero `transition-[width]`, zero `transition-[height`, zero `box-shadow` transitions, zero `transition: all`.
- **Feel check**: Tap buttons rapidly on `390×844` mobile viewport (confirm crisp `scale(0.97)` response and zero sticky hover); switch between tabs in Scene 7 and confirm bars scale smoothly via GPU `scaleX`.
- **Done when**: All mechanical and feel checks pass.
