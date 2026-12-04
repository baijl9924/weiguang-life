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
 * Clean 10-Act Linear Story Timeline (zero nested scene tabs, punchy Stories cadence!):
 * 0 启封 | 1 四季 (2.4s×4 快切浓缩) | 2 老店 (偏爱) | 3 夜灯 (最晚那盏灯)
 * 4 足迹 (跨城游走) | 5 初遇 (初遇×重逢合屏) | 6 高光 | 7 留白 | 8 省心 | 9 终幕
 */
export function computeCinemaSchedule(analysis: LifeAnalysis): CinemaSchedule {
  const seasonReel: SeasonId[] = [...SEASON_ORDER];
  const seasonDurs = [2400, 2400, 2400, 2400];

  const careChapters: CareChapterId[] = ['favorite', 'midnight'];
  const journeyChapters: JourneyChapterId[] = ['wander', 'firsts', 'reunions'];

  const quietSampleCount = Math.min(
    3,
    analysis.seasons.autumn.quietDays.length +
      analysis.seasons.spring.quietDays.length +
      analysis.seasons.summer.quietDays.length +
      analysis.seasons.winter.quietDays.length
  );
  const quietDurs =
    quietSampleCount > 0 ? Array.from({ length: quietSampleCount }, () => 2200) : [3200];

  const helperTabs: HelperTabId[] =
    analysis.subscriptions.length > 0 || analysis.practical.duplicateCharges.length > 0
      ? ['subs', 'habits']
      : ['habits'];
  const helperDurs = helperTabs.map((t) => (t === 'subs' ? 3200 : 3000));

  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);

  const subLists: number[][] = [
    [2600], // 0: 启封
    seasonDurs, // 1: 四季（2.4s 轻快叠化）
    [3600], // 2: 老店（年度偏爱）
    [4000], // 3: 夜灯（最晚那盏灯）
    [3800], // 4: 足迹（跨城游走）
    [4200], // 5: 初遇（勇敢初遇 × 久违重逢）
    [3800], // 6: 高光（为热爱买单）
    quietDurs, // 7: 留白（零消费日历）
    helperDurs, // 8: 省心（续费止损与周预算）
    [3200], // 9: 终幕（9:16 票根海报）
  ];

  const scenes: SceneTimingSpec[] = subLists.map((subDurations) => {
    const totalMs = sum(subDurations);
    const barWeight = Number(Math.max(0.7, Math.min(1.8, totalMs / 4400)).toFixed(2));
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
