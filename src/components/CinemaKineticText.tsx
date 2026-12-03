import React from 'react';

interface CinemaKineticTextProps {
  text: string;
  as?: 'h1' | 'h2' | 'p' | 'span';
  mode?: 'char' | 'clause';
  delayMs?: number;
  stepMs?: number;
  className?: string;
}

/**
 * Kinetic ink-mist cinema typography reveal:
 * Instead of displaying text flatly, each character (for display headlines) or
 * poetic clause (for whisper lines) emerges softly from warm mist into crisp focus.
 */
const CLOSING_PUNCT = /^[，。、；！？：」』》）】”’.,!?;:)]$/;
const OPENING_PUNCT = /^[「『《（【“‘(]$/;

/**
 * Group characters with CJK Kinsoku discipline so closing punctuation (，。、」) never starts a line
 * and opening punctuation (「《) never strands at the end of a line.
 */
function tokenizeKinsokuChars(text: string): string[] {
  const chars = Array.from(text);
  const tokens: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (CLOSING_PUNCT.test(ch) && tokens.length > 0) {
      tokens[tokens.length - 1] += ch;
    } else if (OPENING_PUNCT.test(ch) && i + 1 < chars.length) {
      tokens.push(ch + chars[i + 1]);
      i++;
    } else {
      tokens.push(ch);
    }
  }
  return tokens;
}

export const CinemaKineticText: React.FC<CinemaKineticTextProps> = ({
  text,
  as: Tag = 'h1',
  mode = 'char',
  delayMs = 60,
  stepMs = 34,
  className = '',
}) => {
  const units =
    mode === 'clause'
      ? text
          .split(/(?<=[，。、；！？·—])/)
          .map((s) => s)
          .filter(Boolean)
      : tokenizeKinsokuChars(text);

  return (
    <Tag className={className} aria-label={text}>
      {units.map((unit, idx) => {
        if (unit === ' ') {
          return (
            <span key={idx} aria-hidden="true">
              {' '}
            </span>
          );
        }
        return (
          <span
            key={`${idx}-${unit}`}
            aria-hidden="true"
            className="cinema-ink-unit inline-block"
            style={{
              animationDelay: `${delayMs + idx * stepMs}ms`,
            }}
          >
            {unit}
          </span>
        );
      })}
    </Tag>
  );
};

interface BrushWatermarkProps {
  glyph: string;
  className?: string;
}

/**
 * Monumental translucent brush-calligraphy watermark driven by compositor CSS vars (--px/--py)
 * with ZERO React re-renders on mouse movement.
 */
export const BrushWatermark: React.FC<BrushWatermarkProps> = React.memo(
  ({ glyph, className = '' }) => (
    <span
      aria-hidden="true"
      className={`font-brush pointer-events-none absolute top-1/2 left-1/2 z-[4] select-none text-[210px] leading-none text-[#FCE8BA]/[0.075] transition-transform duration-700 ease-out sm:text-[330px] ${className}`}
      style={{
        transform:
          'translate3d(calc(-50% + var(--px, 0) * 14px), calc(-54% + var(--py, 0) * 10px), 0)',
      }}
    >
      {glyph}
    </span>
  )
);

interface VerticalFilmNoteProps {
  text: string;
}

/**
 * Classical East-Asian cinema vertical frame margin signature (scoped cleanly inside each scene).
 */
export const VerticalFilmNote: React.FC<VerticalFilmNoteProps> = React.memo(({ text }) => (
  <aside
    aria-hidden="true"
    className="font-cinema pointer-events-none absolute top-1/2 left-5 z-20 hidden -translate-y-1/2 items-center gap-3 text-[12px] tracking-[0.32em] text-[#FCE8BA]/48 lg:flex"
    style={{ writingMode: 'vertical-rl' }}
  >
    <span className="inline-block h-7 w-px bg-[#FCE8BA]/30" />
    <span>{text}</span>
    <span className="inline-block h-7 w-px bg-[#FCE8BA]/30" />
  </aside>
));
