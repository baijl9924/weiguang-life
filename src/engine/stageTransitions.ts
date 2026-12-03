/**
 * Mature Open-Source Gentle Stage Transition Choreography Engine (powered by motion@14.14.0).
 * Incorporates principles from:
 * - Emil Kowalski (improve-animations / AUDIT.md): custom silk ease-out curves, no scale(0),
 *   interruptible AnimatePresence, subtle blur-masked crossfades (<8px) to prevent double-exposure.
 * - Jakub Antalik (transitions.dev / transitions-polish): soft focal blur (3px-5px -> 0),
 *   asymmetric faster exit than enter, clean transform/clip-path settle.
 * - Codrops / Swiper CreativeEffect / Chrome View Transitions API: 6 unmistakably distinct
 *   spatial geometries (Lens Bloom, Editorial Curtain, Horizontal Film Pan, Radial Dawn Iris,
 *   Gentle Book-Leaf Turn, Darkroom Polaroid Float) — all silky, unhurried, and zero-dizziness.
 */

import type { TargetAndTransition, Transition, Variants } from 'motion/react';

export type StageTxKind = 'portal' | 'stack' | 'pan' | 'glow' | 'iris' | 'sheet' | 'finale';
export type StageTxMode = 'auto' | StageTxKind;

export interface StageTxCustom {
  kind: StageTxKind;
  dir: 1 | -1;
  reduced: boolean;
}

export interface StageTxMeta {
  kind: StageTxKind;
  label: string;
  shortHint: string;
}

export const STAGE_TX_META: Record<StageTxKind, StageTxMeta> = {
  portal: { kind: 'portal', label: '柔焦穿镜', shortHint: '柔焦穿镜' },
  stack: { kind: 'stack', label: '宣纸柔幕', shortHint: '宣纸柔幕' },
  pan: { kind: 'pan', label: '胶片横移', shortHint: '胶片横移' },
  glow: { kind: 'glow', label: '流光浮镜', shortHint: '流光浮镜' },
  iris: { kind: 'iris', label: '晨曦圆幕', shortHint: '晨曦圆幕' },
  sheet: { kind: 'sheet', label: '书页轻翻', shortHint: '书页轻翻' },
  finale: { kind: 'finale', label: '暗房显影', shortHint: '暗房显影' },
};

export const STAGE_TX_MODES: Array<{ id: StageTxMode; label: string; toast: string }> = [
  { id: 'auto', label: '导演混切', toast: '转场风格：导演混切（7 种柔和转场各不相同）' },
  { id: 'pan', label: '胶片横移', toast: '转场风格：35mm 胶片横向景深推移' },
  { id: 'sheet', label: '书页轻翻', toast: '转场风格：温润手账书页轻翻' },
  { id: 'iris', label: '晨曦圆幕', toast: '转场风格：晨曦光晕有机圆幕绽放' },
  { id: 'glow', label: '流光浮镜', toast: '转场风格：黄昏流光斜幕浮镜' },
  { id: 'portal', label: '柔焦穿镜', toast: '转场风格：电影柔焦穿镜溶入' },
  { id: 'stack', label: '宣纸柔幕', toast: '转场风格：宣纸圆角画布轻揭' },
  { id: 'finale', label: '暗房显影', toast: '转场风格：拍立得暗房浮升显影' },
];

export function resolveStageTxKind(
  fromIdx: number,
  toIdx: number,
  mode: StageTxMode = 'auto'
): StageTxKind {
  if (mode !== 'auto') return mode;
  if (Math.abs(toIdx - fromIdx) === 1) {
    const hi = Math.max(fromIdx, toIdx);
    if (hi === 1) return 'portal';
    if (hi === 2) return 'stack';
    if (hi === 3) return 'pan';
    if (hi === 4) return 'glow';
    if (hi === 5) return 'iris';
    if (hi === 6) return 'sheet';
    return 'finale';
  }
  if (toIdx === 1) return 'portal';
  if (toIdx === 2) return 'stack';
  if (toIdx === 3) return 'pan';
  if (toIdx === 4) return 'glow';
  if (toIdx === 5) return 'iris';
  if (toIdx === 6) return 'sheet';
  if (toIdx === 7) return 'finale';
  return 'portal';
}

const EASE_SILK: [number, number, number, number] = [0.36, 0.04, 0.2, 1];
const EASE_EDITORIAL: [number, number, number, number] = [0.45, 0.04, 0.22, 1];
const EASE_EXIT: [number, number, number, number] = [0.4, 0.05, 0.24, 1];

const BASE_REST: TargetAndTransition = {
  opacity: 1,
  x: '0%',
  y: '0%',
  scale: 1,
  filter: 'blur(0px)',
  pointerEvents: 'auto',
  zIndex: 20,
  transitionEnd: {
    filter: 'none',
    clipPath: 'none',
    pointerEvents: 'auto',
  },
};

function makeTransition(duration: number, ease = EASE_SILK): Transition {
  return { duration, ease };
}

export const STAGE_SCENE_VARIANTS: Variants = {
  initial: (c: StageTxCustom): TargetAndTransition => {
    if (c.reduced) {
      return { opacity: 0 };
    }
    const { kind, dir } = c;
    switch (kind) {
      // 0 -> 1: Soft cinema lens focus drift (Apple / Codrops focal bloom)
      case 'portal':
        return {
          opacity: 0,
          scale: dir > 0 ? 0.92 : 1.08,
          filter: 'blur(6px)',
          zIndex: 20,
        };

      // 1 -> 2: Editorial rounded rice-paper curtain unveil (Codrops / Emil Kowalski clip-path inset)
      case 'stack':
        return {
          opacity: 0.96,
          scale: 1.04,
          clipPath:
            dir > 0
              ? 'inset(100% 0% 0% 0% round 32px)'
              : 'inset(0% 0% 100% 0% round 32px)',
          zIndex: 24,
        };

      // 2 -> 3: 35mm horizontal parallax film pan (Swiper CreativeEffect horizontal depth)
      case 'pan':
        return {
          opacity: 0.72,
          x: dir > 0 ? '100%' : '-100%',
          scale: 0.96,
          filter: 'blur(2.5px)',
          zIndex: 24,
        };

      // 3 -> 4: Golden-hour luminous floating drift (warm diagonal silk veil)
      case 'glow':
        return {
          opacity: 0,
          x: dir > 0 ? '14%' : '-14%',
          y: dir > 0 ? '8%' : '-8%',
          scale: 1.05,
          filter: 'blur(5px)',
          zIndex: 23,
        };

      // 4 -> 5: Organic radial dawn iris bloom (View Transitions API radial mask)
      case 'iris':
        return {
          opacity: 0.94,
          scale: 1.045,
          clipPath: 'circle(0% at 50% 48%)',
          zIndex: 24,
        };

      // 4 -> 5: Gentle 3D editorial book-leaf turn (entering leaf arcs cleanly over receding page, zero Z-clip!)
      case 'sheet':
        return {
          opacity: 0.16,
          x: dir > 0 ? '28%' : '-28%',
          rotateY: dir > 0 ? -18 : 18,
          scale: 0.96,
          filter: 'blur(3px)',
          transformPerspective: 1400,
          transformOrigin: dir > 0 ? '100% 50%' : '0% 50%',
          zIndex: 24,
        };

      // 5 -> 6: Soft floating polaroid darkroom reveal
      case 'finale':
        return {
          opacity: 0,
          y: dir > 0 ? '8%' : '-8%',
          scale: 0.91,
          rotate: dir > 0 ? -1.8 : 1.8,
          filter: 'blur(6px)',
          zIndex: 22,
        };
    }
  },

  animate: (c: StageTxCustom): TargetAndTransition => {
    if (c.reduced) {
      return {
        opacity: 1,
        pointerEvents: 'auto',
        transition: { duration: 0.24, ease: 'easeOut' },
      };
    }
    const { kind } = c;
    if (kind === 'iris') {
      return {
        opacity: 1,
        scale: 1,
        clipPath: 'circle(112% at 50% 48%)',
        pointerEvents: 'auto',
        zIndex: 20,
        transitionEnd: { clipPath: 'none', pointerEvents: 'auto' },
        transition: makeTransition(0.92, EASE_EDITORIAL),
      };
    }
    if (kind === 'stack') {
      return {
        opacity: 1,
        scale: 1,
        clipPath: 'inset(0% 0% 0% 0% round 0px)',
        pointerEvents: 'auto',
        zIndex: 20,
        transitionEnd: { clipPath: 'none', pointerEvents: 'auto' },
        transition: makeTransition(0.86, EASE_EDITORIAL),
      };
    }
    if (kind === 'pan') {
      return {
        ...BASE_REST,
        transition: makeTransition(0.84, EASE_EDITORIAL),
      };
    }
    if (kind === 'glow') {
      return {
        ...BASE_REST,
        transition: makeTransition(0.88, EASE_SILK),
      };
    }
    if (kind === 'sheet') {
      return {
        ...BASE_REST,
        rotateY: 0,
        transformPerspective: 1350,
        transition: makeTransition(0.86, EASE_EDITORIAL),
      };
    }
    if (kind === 'finale') {
      return {
        ...BASE_REST,
        rotate: 0,
        transition: makeTransition(0.88, EASE_SILK),
      };
    }
    // portal
    return {
      ...BASE_REST,
      transition: makeTransition(0.86, EASE_SILK),
    };
  },

  exit: (c: StageTxCustom): TargetAndTransition => {
    if (c.reduced) {
      return {
        opacity: 0,
        pointerEvents: 'none',
        transition: { duration: 0.18, ease: 'easeOut' },
      };
    }
    const { kind, dir } = c;
    switch (kind) {
      case 'portal':
        return {
          opacity: 0,
          scale: dir > 0 ? 1.08 : 0.92,
          filter: 'blur(6px)',
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.72, EASE_EXIT),
        };

      case 'stack':
        return {
          opacity: 0.24,
          scale: 0.93,
          y: dir > 0 ? '-3%' : '3%',
          filter: 'blur(3px)',
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.78, EASE_EDITORIAL),
        };

      case 'pan':
        return {
          opacity: 0.18,
          x: dir > 0 ? '-34%' : '34%',
          scale: 0.93,
          filter: 'blur(2.5px)',
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.76, EASE_EDITORIAL),
        };

      case 'glow':
        return {
          opacity: 0,
          x: dir > 0 ? '-10%' : '10%',
          y: dir > 0 ? '-5%' : '5%',
          scale: 0.94,
          filter: 'blur(4px)',
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.74, EASE_EXIT),
        };

      case 'iris':
        return {
          opacity: 0.35,
          scale: 0.96,
          filter: 'blur(2.5px)',
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.82, EASE_EDITORIAL),
        };

      case 'sheet':
        return {
          opacity: 0,
          x: dir > 0 ? '-14%' : '14%',
          scale: 0.94,
          filter: 'blur(3px)',
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.72, EASE_EDITORIAL),
        };

      case 'finale':
        return {
          opacity: 0,
          scale: 0.92,
          y: dir > 0 ? '-3%' : '3%',
          filter: 'blur(4.5px)',
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.72, EASE_EXIT),
        };
    }
  },
};
