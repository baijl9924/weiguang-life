/**
 * Stage Transition Choreography Engine (powered by motion@14.14.0).
 * Strictly follows Emil Kowalski's motion craft & 120Hz 8ms frame budget:
 * - Strong ease-out [0.23, 1, 0.32, 1] and drawer curve [0.32, 0.72, 0, 1] (zero sluggish ease-in)
 * - Pure GPU-composited transform, opacity, and clip-path only (zero full-screen filter: blur)
 * - Asymmetric faster exit (280-360ms) than enter (420-520ms) for interruptible rapid navigation
 * - Graceful opacity-only fallback under prefers-reduced-motion: reduce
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
  portal: { kind: 'portal', label: '穿镜入画', shortHint: '穿镜入画' },
  stack: { kind: 'stack', label: '宣纸轻揭', shortHint: '宣纸轻揭' },
  pan: { kind: 'pan', label: '胶片横移', shortHint: '胶片横移' },
  glow: { kind: 'glow', label: '流光浮镜', shortHint: '流光浮镜' },
  iris: { kind: 'iris', label: '晨曦圆幕', shortHint: '晨曦圆幕' },
  sheet: { kind: 'sheet', label: '书页轻翻', shortHint: '书页轻翻' },
  finale: { kind: 'finale', label: '暗房显影', shortHint: '暗房显影' },
};

export const STAGE_TX_MODES: Array<{ id: StageTxMode; label: string; toast: string }> = [
  { id: 'auto', label: '导演混切', toast: '转场风格：导演混切（7 种柔和转场各不相同）' },
  { id: 'pan', label: '胶片横移', toast: '转场风格：35mm 胶片横向推移' },
  { id: 'sheet', label: '书页轻翻', toast: '转场风格：温润手账书页轻翻' },
  { id: 'iris', label: '晨曦圆幕', toast: '转场风格：晨曦有机圆幕绽放' },
  { id: 'glow', label: '流光浮镜', toast: '转场风格：黄昏斜幕浮镜' },
  { id: 'portal', label: '穿镜入画', toast: '转场风格：电影穿镜溶入' },
  { id: 'stack', label: '宣纸轻揭', toast: '转场风格：宣纸画布轻揭' },
  { id: 'finale', label: '暗房显影', toast: '转场风格：拍立得暗房浮升' },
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

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
const EASE_DRAWER: [number, number, number, number] = [0.32, 0.72, 0, 1];

const BASE_REST: TargetAndTransition = {
  opacity: 1,
  x: '0%',
  y: '0%',
  scale: 1,
  pointerEvents: 'auto',
  zIndex: 20,
  transitionEnd: {
    clipPath: 'none',
    pointerEvents: 'auto',
  },
};

function makeTransition(duration: number, ease = EASE_OUT): Transition {
  return { duration, ease };
}

export const STAGE_SCENE_VARIANTS: Variants = {
  initial: (c: StageTxCustom): TargetAndTransition => {
    if (c.reduced) {
      return { opacity: 0 };
    }
    const { kind, dir } = c;
    switch (kind) {
      case 'portal':
        return {
          opacity: 0,
          scale: dir > 0 ? 0.94 : 1.05,
          zIndex: 20,
        };

      case 'stack':
        return {
          opacity: 0.98,
          scale: 1.02,
          clipPath:
            dir > 0
              ? 'inset(100% 0% 0% 0% round 28px)'
              : 'inset(0% 0% 100% 0% round 28px)',
          zIndex: 24,
        };

      case 'pan':
        return {
          opacity: 0.85,
          x: dir > 0 ? '96%' : '-96%',
          scale: 0.97,
          zIndex: 24,
        };

      case 'glow':
        return {
          opacity: 0,
          x: dir > 0 ? '10%' : '-10%',
          y: dir > 0 ? '5%' : '-5%',
          scale: 1.03,
          zIndex: 23,
        };

      case 'iris':
        return {
          opacity: 0.96,
          scale: 1.03,
          clipPath: 'circle(4% at 50% 48%)',
          zIndex: 24,
        };

      case 'sheet':
        return {
          opacity: 0.25,
          x: dir > 0 ? '22%' : '-22%',
          rotateY: dir > 0 ? -12 : 12,
          scale: 0.97,
          transformPerspective: 1400,
          transformOrigin: dir > 0 ? '100% 50%' : '0% 50%',
          zIndex: 24,
        };

      case 'finale':
        return {
          opacity: 0,
          y: dir > 0 ? '6%' : '-6%',
          scale: 0.94,
          rotate: dir > 0 ? -1.2 : 1.2,
          zIndex: 22,
        };
    }
  },

  animate: (c: StageTxCustom): TargetAndTransition => {
    if (c.reduced) {
      return {
        opacity: 1,
        pointerEvents: 'auto',
        transition: { duration: 0.2, ease: 'easeOut' },
      };
    }
    const { kind } = c;
    if (kind === 'iris') {
      return {
        opacity: 1,
        scale: 1,
        clipPath: 'circle(115% at 50% 48%)',
        pointerEvents: 'auto',
        zIndex: 20,
        transitionEnd: { clipPath: 'none', pointerEvents: 'auto' },
        transition: makeTransition(0.52, EASE_DRAWER),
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
        transition: makeTransition(0.48, EASE_DRAWER),
      };
    }
    if (kind === 'pan') {
      return {
        ...BASE_REST,
        transition: makeTransition(0.46, EASE_DRAWER),
      };
    }
    if (kind === 'glow') {
      return {
        ...BASE_REST,
        transition: makeTransition(0.46, EASE_OUT),
      };
    }
    if (kind === 'sheet') {
      return {
        ...BASE_REST,
        rotateY: 0,
        transformPerspective: 1350,
        transition: makeTransition(0.46, EASE_OUT),
      };
    }
    if (kind === 'finale') {
      return {
        ...BASE_REST,
        rotate: 0,
        transition: makeTransition(0.48, EASE_OUT),
      };
    }
    return {
      ...BASE_REST,
      transition: makeTransition(0.44, EASE_OUT),
    };
  },

  exit: (c: StageTxCustom): TargetAndTransition => {
    if (c.reduced) {
      return {
        opacity: 0,
        pointerEvents: 'none',
        transition: { duration: 0.16, ease: 'easeOut' },
      };
    }
    const { kind, dir } = c;
    switch (kind) {
      case 'portal':
        return {
          opacity: 0,
          scale: dir > 0 ? 1.05 : 0.94,
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.32, EASE_OUT),
        };

      case 'stack':
        return {
          opacity: 0.25,
          scale: 0.95,
          y: dir > 0 ? '-2.5%' : '2.5%',
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.34, EASE_DRAWER),
        };

      case 'pan':
        return {
          opacity: 0.2,
          x: dir > 0 ? '-28%' : '28%',
          scale: 0.95,
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.34, EASE_DRAWER),
        };

      case 'glow':
        return {
          opacity: 0,
          x: dir > 0 ? '-8%' : '8%',
          y: dir > 0 ? '-4%' : '4%',
          scale: 0.96,
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.32, EASE_OUT),
        };

      case 'iris':
        return {
          opacity: 0.35,
          scale: 0.97,
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.36, EASE_DRAWER),
        };

      case 'sheet':
        return {
          opacity: 0,
          x: dir > 0 ? '-12%' : '12%',
          scale: 0.96,
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.3, EASE_OUT),
        };

      case 'finale':
        return {
          opacity: 0,
          scale: 0.95,
          y: dir > 0 ? '-2.5%' : '2.5%',
          pointerEvents: 'none',
          zIndex: 10,
          transition: makeTransition(0.32, EASE_OUT),
        };
    }
  },
};
