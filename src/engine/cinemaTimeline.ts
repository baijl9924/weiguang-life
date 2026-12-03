import type { LifeAnalysis, SeasonId } from '../types';
import { SEASON_ORDER } from '../data/sampleLedger';

export type HelperTabId = 'subs' | 'habits' | 'quick';
export type CareChapterId = 'favorite' | 'midnight';
export type JourneyChapterId = 'wander' | 'firsts' | 'reunions';

export interface SceneTimingSpec {
  /** Total duration of this scene in ms when global auto-play is active */
  totalMs: number;
  /** Visual flex weight in the top Story progress reel (non-uniform pacing!) */
  barWeight: number;
  /** Per sub-beat durations (ms) so every sub-item completes before advancing */
  subDurations: number[];
}

export interface CinemaSchedule {
  scenes: SceneTimingSpec[];
  seasonReel: SeasonId[];
  careChapters: CareChapterId[];
  journeyChapters: JourneyChapterId[];
  helperTabs: HelperTabId[];
}

/**
 * Refined 7-Act Big-Tech Film Festival Timeline (punchy 45-55s arc, zero drag!):
 * 0 启封 (双主角首屏) | 1 四季 (春→夏→秋→冬) | 2 照顾 (偏爱老店 → 深夜独白)
 * 3 足迹 (游走 → 初遇 → 重逢) | 4 留白 (日历) | 5 省心 (续费/重复扣款 → 体检与周预算) | 6 终幕 (3D典藏海报)
 */
export function computeCinemaSchedule(analysis: LifeAnalysis): CinemaSchedule {
  const seasonReel: SeasonId[] = [...SEASON_ORDER];
  const seasonDurs = [3800, 3800, 3800, 2600];

  const careChapters: CareChapterId[] = ['favorite', 'midnight'];
  const careDurs = [3800, 4200];

  const journeyChapters: JourneyChapterId[] = ['wander', 'firsts', 'reunions'];
  const journeyDurs = [3600, 3600, 3600];

  const quietSampleCount = Math.min(
    3,
    analysis.seasons.autumn.quietDays.length +
      analysis.seasons.spring.quietDays.length +
      analysis.seasons.summer.quietDays.length +
      analysis.seasons.winter.quietDays.length
  );
  const quietDurs =
    quietSampleCount > 0 ? Array.from({ length: quietSampleCount }, () => 2500) : [3600];

  const helperTabs: HelperTabId[] =
    analysis.subscriptions.length > 0 || analysis.practical.duplicateCharges.length > 0
      ? ['subs', 'habits']
      : ['habits'];
  const helperDurs = helperTabs.map((t) => (t === 'subs' ? 3400 : 3200));

  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);

  const subLists: number[][] = [
    [2800], // 0: 启封
    seasonDurs, // 1: 四季
    careDurs, // 2: 照顾（偏爱 + 深夜）
    journeyDurs, // 3: 足迹（游走 + 初遇 + 重逢）
    [4200], // 4: 高光（为热爱买单的高光时刻 + AI 审片滤镜）
    quietDurs, // 5: 留白
    helperDurs, // 6: 省心（续费/重复扣款 + 体检周预算）
    [3200], // 7: 终幕
  ];

  const scenes: SceneTimingSpec[] = subLists.map((subDurations) => {
    const totalMs = sum(subDurations);
    const barWeight = Number(Math.max(0.6, Math.min(2.1, totalMs / 4800)).toFixed(2));
    return {
      totalMs,
      barWeight,
      subDurations,
    };
  });

  return { scenes, seasonReel, careChapters, journeyChapters, helperTabs };
}

export function getSubStepStartOffset(subIdx: number, subDurations: number[]): number {
  let acc = 0;
  const clamped = Math.max(0, Math.min(subDurations.length - 1, subIdx));
  for (let i = 0; i < clamped; i++) {
    acc += subDurations[i];
  }
  return acc;
}

export function resolveSubStepIndex(elapsedMs: number, subDurations: number[]): number {
  let acc = 0;
  for (let i = 0; i < subDurations.length; i++) {
    acc += subDurations[i];
    if (elapsedMs < acc) return i;
  }
  return Math.max(0, subDurations.length - 1);
}
