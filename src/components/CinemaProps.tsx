import React, { useEffect, useRef, useState } from 'react';

/**
 * Scene 0: Tactile NetEase x Alipay "Press & Hold OR Tap to Unseal 2026" Ritual.
 * Supports instant click AND satisfying 520ms hold-to-charge ring with vinyl disc center.
 */
export const UnsealVinylButton: React.FC<{ onUnseal: () => void }> = ({ onUnseal }) => {
  const [holding, setHolding] = useState(false);
  const [unsealed, setUnsealed] = useState(false);
  const holdTimerRef = useRef<number | null>(null);
  const didFireRef = useRef(false);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    };
  }, []);

  const triggerLaunch = () => {
    if (didFireRef.current) return;
    didFireRef.current = true;
    setHolding(false);
    setUnsealed(true);
    window.setTimeout(() => {
      onUnseal();
      window.setTimeout(() => {
        didFireRef.current = false;
        setUnsealed(false);
      }, 600);
    }, 180);
  };

  const handlePointerDown = () => {
    didFireRef.current = false;
    setHolding(true);
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      triggerLaunch();
    }, 480);
  };

  const handlePointerUpOrCancel = (isClickRelease: boolean) => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHolding(false);
    if (isClickRelease && !didFireRef.current) {
      triggerLaunch();
    }
  };

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerUp={() => handlePointerUpOrCancel(true)}
      onPointerLeave={() => handlePointerUpOrCancel(false)}
      onPointerCancel={() => handlePointerUpOrCancel(false)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerLaunch();
        }
      }}
      aria-label="开启年度放映"
      className="group relative mx-auto flex h-[118px] w-[118px] cursor-pointer items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C83428]"
    >
      {/* Breathing outer vermilion seal pulse */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-3 rounded-full border border-[#C83428]/35 transition-transform duration-500 ${
          holding ? 'scale-110 border-[#C83428]/75' : unsealed ? 'scale-150 opacity-0' : 'seal-breathe-ring'
        }`}
      />

      {/* Interactive radial hold-charge SVG ring */}
      <svg
        viewBox="0 0 120 120"
        className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r="56"
          fill="none"
          stroke="rgba(200, 52, 40, 0.16)"
          strokeWidth="2.5"
        />
        <circle
          cx="60"
          cy="60"
          r="56"
          fill="none"
          stroke="#C83428"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="352"
          strokeDashoffset={holding || unsealed ? '0' : '352'}
          style={{
            transition: holding
              ? 'stroke-dashoffset 480ms linear'
              : 'stroke-dashoffset 220ms ease-out',
          }}
        />
      </svg>

      {/* Tactile center spinning vinyl + vermilion wax seal */}
      <div
        className={`relative flex h-[96px] w-[96px] items-center justify-center rounded-full shadow-[0_16px_36px_-10px_rgba(145,28,22,0.45)] transition-transform duration-300 ${
          holding ? 'scale-95' : unsealed ? 'scale-110' : 'group-hover:scale-105'
        }`}
        style={{
          background: 'radial-gradient(circle at 35% 30%, #DF4537 0%, #B72621 62%, #8A1816 100%)',
        }}
      >
        <span
          aria-hidden="true"
          className="vinyl-turntable-spin pointer-events-none absolute inset-[5px] rounded-full border border-dashed border-[#FFE8C8]/45"
        />
        <div className="relative z-10 text-center text-[#FFF8EE]">
          <span className="font-brush block text-[26px] leading-none tracking-[0.08em]">启封</span>
          <span className="mt-1 block text-[10px] tracking-[0.14em] text-[#FFE4C4]/90">
            按住 / 轻点
          </span>
        </div>
      </div>
    </button>
  );
};

/**
 * Scene 3 (Midnight Spotlight): Live Analog Clock + 24h Luminous Ring.
 * Hands smoothly sweep from 12:00 to the user's exact latest order time (e.g. 23:48) when scene arrives!
 */
export const MidnightAnalogClock: React.FC<{
  timeStr: string;
  hourlyCounts: number[];
  active: boolean;
}> = ({ timeStr, hourlyCounts, active }) => {
  const [hhRaw, mmRaw] = (timeStr || '23:30').split(':').map(Number);
  const hh = Number.isFinite(hhRaw) ? hhRaw : 23;
  const mm = Number.isFinite(mmRaw) ? mmRaw : 30;
  const hourDeg = ((hh % 12) + mm / 60) * 30;
  const minuteDeg = mm * 6;
  const maxVal = Math.max(1, ...hourlyCounts);

  return (
    <div className="flex flex-col items-center">
      <div className="relative mx-auto flex h-[212px] w-[212px] items-center justify-center">
        <svg
          viewBox="0 0 248 248"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={`深夜时钟指针指向 ${timeStr}，外圈显示 24 小时下单节律`}
        >
          {/* Outer 24h activity ticks */}
          {hourlyCounts.map((count, h) => {
            const angleDeg = (h / 24) * 360 - 90;
            const rad = (angleDeg * Math.PI) / 180;
            const isNight = h >= 22 || h <= 4;
            const ratio = count / maxVal;
            const r1 = 80;
            const r2 = r1 + 5 + ratio * 18;
            return (
              <line
                key={h}
                x1={124 + Math.cos(rad) * r1}
                y1={124 + Math.sin(rad) * r1}
                x2={124 + Math.cos(rad) * r2}
                y2={124 + Math.sin(rad) * r2}
                stroke={
                  isNight && count > 0
                    ? '#FFB86B'
                    : count > 0
                      ? 'rgba(255,255,255,0.36)'
                      : 'rgba(255,255,255,0.10)'
                }
                strokeWidth={isNight && count > 0 ? '3.2' : '1.6'}
                strokeLinecap="round"
              />
            );
          })}

          {/* 4 Crisp Cardinal 24h Labels so every viewer reads the circadian ring instantly! */}
          <text x="124" y="14" textAnchor="middle" fill="#FFB86B" fontSize="10.5" className="font-mono-num">
            00:00
          </text>
          <text x="234" y="128" textAnchor="middle" fill="#A89F96" fontSize="10" className="font-mono-num">
            06
          </text>
          <text x="124" y="242" textAnchor="middle" fill="#A89F96" fontSize="10.5" className="font-mono-num">
            12:00
          </text>
          <text x="14" y="128" textAnchor="middle" fill="#A89F96" fontSize="10" className="font-mono-num">
            18
          </text>

          {/* Inner dark dial face */}
          <circle
            cx="124"
            cy="124"
            r="68"
            fill="#0B0B14"
            stroke="rgba(255, 198, 130, 0.36)"
            strokeWidth="1.2"
          />

          {/* 12 clock dots */}
          {Array.from({ length: 12 }).map((_, i) => {
            const rad = ((i * 30 - 90) * Math.PI) / 180;
            const major = i % 3 === 0;
            return (
              <circle
                key={i}
                cx={124 + Math.cos(rad) * 57}
                cy={124 + Math.sin(rad) * 57}
                r={major ? '2.2' : '1.1'}
                fill={major ? '#FFD49B' : 'rgba(255,255,255,0.3)'}
              />
            );
          })}

          {/* Animated Hour Hand */}
          <g
            style={{
              transformOrigin: '124px 124px',
              transform: `rotate(${active ? hourDeg : 0}deg)`,
              transition: active
                ? 'transform 1100ms cubic-bezier(0.22, 1, 0.36, 1) 180ms'
                : 'none',
            }}
          >
            <line
              x1="124"
              y1="124"
              x2="124"
              y2="88"
              stroke="#FFE3B8"
              strokeWidth="3.6"
              strokeLinecap="round"
            />
          </g>

          {/* Animated Minute Hand */}
          <g
            style={{
              transformOrigin: '124px 124px',
              transform: `rotate(${active ? minuteDeg : -120}deg)`,
              transition: active
                ? 'transform 1250ms cubic-bezier(0.22, 1, 0.36, 1) 180ms'
                : 'none',
            }}
          >
            <line
              x1="124"
              y1="128"
              x2="124"
              y2="72"
              stroke="#FF9F5A"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>

          {/* Center glowing pin */}
          <circle cx="124" cy="124" r="4.5" fill="#FF9F5A" stroke="#0B0B14" strokeWidth="1.5" />
        </svg>
      </div>
      <p className="mt-1.5 flex items-center gap-3 text-[10.5px] text-[#B5AAA0]">
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-3 rounded-full bg-[#FFB86B]" aria-hidden="true" />
          22:00 后深夜亮灯
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-3 rounded-full bg-white/35" aria-hidden="true" />
          白天日常节律
        </span>
      </p>
    </div>
  );
};

/**
 * Scene 5: Organic sunlit window-leaf shadow gobo gently swaying across cream rice paper.
 */
export const SunlitLeafShadows: React.FC = () => (
  <svg
    viewBox="0 0 600 500"
    className="leaf-shadow-gobo pointer-events-none absolute -top-10 -right-14 h-[340px] w-[380px] opacity-[0.095]"
    aria-hidden="true"
  >
    <g fill="#47321E">
      <path d="M 600 20 Q 470 90 360 220 Q 430 160 510 140 Q 420 210 310 330 Q 410 250 530 220 L 600 180 Z" />
      <ellipse cx="420" cy="110" rx="58" ry="20" transform="rotate(-32 420 110)" />
      <ellipse cx="330" cy="185" rx="64" ry="22" transform="rotate(-44 330 185)" />
      <ellipse cx="475" cy="195" rx="52" ry="18" transform="rotate(-18 475 195)" />
      <ellipse cx="265" cy="285" rx="54" ry="18" transform="rotate(-38 265 285)" />
      <ellipse cx="395" cy="295" rx="48" ry="16" transform="rotate(-22 395 295)" />
      <ellipse cx="520" cy="295" rx="50" ry="17" transform="rotate(-12 520 295)" />
    </g>
  </svg>
);
