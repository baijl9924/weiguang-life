# 001 — Eliminate Inherited CSS-Variable Parallax & Per-Frame React `setState`

- **Status**: DONE
- **Commit**: `7643914`
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 3 files (`src/App.tsx`, `src/components/CinemaScenes.tsx`, `src/components/RollingNumber.tsx`)

## Problem

1. **Inherited CSS variables written on root every pointermove frame** (`src/App.tsx:857-869`):
```ts
const el = rootRef.current;
if (!el) return;
el.style.setProperty('--px', pendingParallaxRef.current.x.toFixed(3));
el.style.setProperty('--py', pendingParallaxRef.current.y.toFixed(3));
```
CSS custom properties inherit down the entire DOM tree. Updating `--px`/`--py` on `rootRef` forces full-tree style recalculation across the 8-act stage, copilot panel, and sheets on every mouse movement frame.

2. **Inherited CSS variables on 3D poster card** (`src/components/CinemaScenes.tsx:3014-3021`):
```ts
card.style.setProperty('--gx', (px * 2).toFixed(3));
card.style.setProperty('--gy', (py * 2).toFixed(3));
```
Mutating `--gx`/`--gy` on `posterCardRef` recalculates styles for every receipt line, barcode bar, and badge inside the poster on every `mousemove`.

3. **Per-frame React `setState` in `requestAnimationFrame`** (`src/components/RollingNumber.tsx:46-54`):
```ts
const tick = (now: number) => {
  const elapsed = now - startTime;
  const t = Math.min(1, elapsed / durationMs);
  const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
  setDisplay(Math.round(eased * value));
  if (t < 1) rafId = requestAnimationFrame(tick);
};
```
Calling `setDisplay` on every animation frame triggers a full React component render on every 8ms/16ms frame.

## Target

1. Remove `handlePointerMove` and `--px`/`--py` writes from `src/App.tsx`, and remove `--px`/`--py` inline `transform` on `CinemaBackdrop` (`src/components/CinemaScenes.tsx:135-138`) — backdrops already have GPU-composited Ken Burns motion.
2. Attach a dedicated `holoGlareRef` directly to `.holo-specular-glare` in `src/components/CinemaScenes.tsx` and update `holoGlareRef.current.style.transform = \`translate3d(${(px * 64).toFixed(1)}%, ${(py * 36).toFixed(1)}%, 0)\`` directly (zero inherited CSS variables). Remove `calc(var(--gx, 0) * ...)` from `.holo-specular-glare` in `src/index.css:1357`.
3. Rewrite `src/components/RollingNumber.tsx` to mutate `spanRef.current.textContent` directly inside `requestAnimationFrame` (zero `setState` calls during animation), only updating text synchronously on reduced-motion / inactive states.

## Repo conventions to follow

- Direct ref style updates already exist in `src/App.tsx:539-541` (`activeBarRef.current.style.transform = ...`). Follow that exact zero-render DOM mutation pattern.

## Steps

1. In `src/App.tsx`: remove `parallaxRafRef`, `pendingParallaxRef`, `handlePointerMove`, and `onPointerMove={handlePointerMove}` on the root `<div>`.
2. In `src/components/CinemaScenes.tsx`:
   - In `CinemaBackdrop`: remove `style={{ transform: 'translate3d(calc(var(--px, 0) * -8px), ...)' }}` and `transition-transform`.
   - In Scene 7 finale poster: add `const holoGlareRef = useRef<HTMLDivElement | null>(null);`, attach `ref={holoGlareRef}` to `.holo-specular-glare`, replace `card.style.setProperty('--gx'/'--gy', ...)` with direct `holoGlareRef.current.style.transform = ...` (gated on `@media (prefers-reduced-motion: reduce)` check).
3. In `src/index.css`: remove `transform: translate3d(calc(var(--gx, 0) * 32%), ...)` from `.holo-specular-glare`.
4. In `src/components/RollingNumber.tsx`: replace `useState` rAF updates with `useRef<HTMLSpanElement>` + direct `textContent` updates.

## Boundaries

- Do NOT modify `RollingNumber` props interface (`value`, `active`, `delayMs`, `durationMs`, `className`).
- Do NOT add new dependencies.

## Verification

- **Mechanical**: `npm run build && npm test` passes with 0 TypeScript or test errors.
- **Feel check**: Move cursor across desktop stage and over Scene 8 Holo poster; verify smooth 3D tilt + specular sheen with zero DevTools style-recalc spikes; navigate to Scene 3/4/6 and verify counters roll smoothly from `0` to target value and snap immediately when `prefers-reduced-motion: reduce` is enabled.
- **Done when**: Zero occurrences of `setProperty('--px'`, `setProperty('--py'`, `setProperty('--gx'`, `setProperty('--gy'`, and zero `setState` inside `requestAnimationFrame` in `RollingNumber.tsx`.
