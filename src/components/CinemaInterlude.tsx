import React from 'react';
import { CinemaKineticText } from './CinemaKineticText';

interface InterludeMeta {
  title: string;
  whisper: string;
}

const INTERLUDE_MAP: Record<number, InterludeMeta> = {
  1: { title: '四季流转', whisper: '光阴在窗前换了四次颜色' },
  2: { title: '偏爱老店', whisper: '有一扇熟悉的门，把日子稳稳接住' },
  3: { title: '最晚那盏灯', whisper: '深夜亮起的光，替你记着认真奔忙' },
  4: { title: '城市足迹', whisper: '远方的风，总值得去吹一阵' },
  5: { title: '初遇与重逢', whisper: '敢去第一次，也记得回头看看老地方' },
  6: { title: '高光犒赏', whisper: '为真正热爱与发光的时刻买单' },
  7: { title: '安静留白', whisper: '没花钱的日子，时间彻底归自己' },
  8: { title: '温柔体检', whisper: '把漏掉的小钱，换成更好的热爱' },
  9: { title: '终幕封卷', whisper: '点击翻开你的年度典藏海报' },
};

const ROOTED_INTERLUDE: InterludeMeta = {
  title: '安稳足迹',
  whisper: '在一座城的日常里，把日子过出质感',
};

interface CinemaInterludeProps {
  targetSceneIndex: number | null;
  phase: 'hidden' | 'showing' | 'fading';
  stayedRooted?: boolean;
  onSkip: () => void;
}

/**
 * Ultra-light non-blocking bottom whisper ribbon during automatic cuts (zero overlap on top bars/tabs!).
 */
export const CinemaInterlude: React.FC<CinemaInterludeProps> = ({
  targetSceneIndex,
  phase,
  stayedRooted,
}) => {
  if (phase === 'hidden' || targetSceneIndex === null) return null;
  const info =
    targetSceneIndex === 4 && stayedRooted
      ? ROOTED_INTERLUDE
      : INTERLUDE_MAP[targetSceneIndex];
  if (!info) return null;

  return (
    <div
      key={`ribbon-${targetSceneIndex}`}
      role="presentation"
      data-testid="cinema-interlude"
      data-phase={phase}
      className="cinema-interlude pointer-events-none absolute right-0 bottom-[38px] left-0 z-[38] flex justify-center px-4"
    >
      <div className="flex items-center gap-2 rounded-full border border-[#E6BC72]/32 bg-[#171310]/88 px-4 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#E6BC72]" aria-hidden="true" />
        <CinemaKineticText
          text={info.title}
          as="span"
          mode="char"
          delayMs={0}
          stepMs={18}
          className="font-brush text-[16px] leading-none tracking-[0.08em] text-[#E6BC72]"
        />
        <span className="text-[11px] text-[#E6D9C6]/88">{info.whisper}</span>
      </div>
    </div>
  );
};
