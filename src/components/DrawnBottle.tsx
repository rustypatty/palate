import { useId } from 'react';
import { bottleColors, bottleShape, labelLines, labelText, type BottleShape, type DrawnWine } from '../lib/drawnBottle';

interface Geometry {
  /** The bottle's outline, in a 60 × 200 box. */
  outline: string;
  /** The foil over the neck. */
  capsule: { x: number; width: number; height: number };
  label: { x: number; y: number; width: number; height: number };
}

const SHAPES: Record<BottleShape, Geometry> = {
  // High, sharp shoulders.
  bordeaux: {
    outline: 'M25 4h10v50c0 9 17 11 17 25v109a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V79c0-14 17-16 17-25z',
    capsule: { x: 24.4, width: 11.2, height: 30 },
    label: { x: 8, y: 110, width: 44, height: 58 },
  },
  // Long, sloping shoulders.
  burgundy: {
    outline: 'M25 4h10v38c0 22 19 30 19 58v88a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6v-88c0-28 19-36 19-58z',
    capsule: { x: 24.4, width: 11.2, height: 28 },
    label: { x: 6, y: 116, width: 48, height: 56 },
  },
  // Piedmont's Albeisa: sloping, a little slimmer and taller in the neck.
  albeisa: {
    outline: 'M25.5 4h9v44c0 19 17 27 17 52v88a6 6 0 0 1-6 6h-31a6 6 0 0 1-6-6v-88c0-25 17-33 17-52z',
    capsule: { x: 24.9, width: 10.2, height: 30 },
    label: { x: 8.5, y: 118, width: 43, height: 56 },
  },
  // Alsace, Germany, Austria: tall and slender.
  flute: {
    outline: 'M26 4h8v52c0 24 13 32 13 58v75a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5v-75c0-26 13-34 13-58z',
    capsule: { x: 25.4, width: 9.2, height: 32 },
    label: { x: 13, y: 128, width: 34, height: 50 },
  },
  // Sparkling: wide and heavy.
  champagne: {
    outline: 'M24 4h12v36c0 24 20 30 20 58v89a7 7 0 0 1-7 7H11a7 7 0 0 1-7-7V98c0-28 20-34 20-58z',
    capsule: { x: 23.2, width: 13.6, height: 42 },
    label: { x: 4, y: 118, width: 52, height: 56 },
  },
};

/** Rough width of a line of text (the fonts' average glyph is a little over half the size). */
const estimate = (text: string, size: number, caps = false) => text.length * size * (caps ? 0.68 : 0.56);

/** Text that shrinks to the label's width when it's too long. */
function Line({ text, x, y, size, width, caps = false, className }: { text: string; x: number; y: number; size: number; width: number; caps?: boolean; className: string }) {
  const tooWide = estimate(text, size, caps) > width;
  return (
    <text x={x} y={y} className={className} fontSize={size} textAnchor="middle" {...(tooWide ? { textLength: width, lengthAdjust: 'spacingAndGlyphs' } : {})}>
      {text}
    </text>
  );
}

/**
 * A wine with no photo, drawn: its region's bottle shape, glass and foil in its style's colours,
 * and a simple label with the producer, the wine and the vintage.
 */
export function DrawnBottle({ wine }: { wine: DrawnWine }) {
  const id = useId().replace(/:/g, '');
  const shape = SHAPES[bottleShape(wine)];
  const c = bottleColors(wine.style);
  const { over, title, vintage } = labelText(wine);
  const { label } = shape;
  const mid = label.x + label.width / 2;
  const inner = label.width - 7;
  const titleSize = label.width < 40 ? 5.6 : 6.6;
  const lines = labelLines(title, Math.max(8, Math.floor(inner / (titleSize * 0.56))), 2);
  // Title lines sit in the middle of the label, producer above, vintage below.
  const titleTop = label.y + label.height / 2 - ((lines.length - 1) * titleSize * 1.08) / 2 + titleSize * 0.35;

  return (
    <svg className="drawn-bottle" viewBox="0 0 60 200" role="img" aria-label={[over, title, vintage].filter(Boolean).join(' ')}>
      <defs>
        <linearGradient id={`glass-${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={c.glass} />
          <stop offset="0.22" stopColor={c.shine} />
          <stop offset="0.42" stopColor={c.glass} />
          <stop offset="1" stopColor={c.glass} stopOpacity="0.92" />
        </linearGradient>
        <clipPath id={`clip-${id}`}>
          <path d={shape.outline} />
        </clipPath>
      </defs>
      <path d={shape.outline} fill={`url(#glass-${id})`} />
      <g clipPath={`url(#clip-${id})`}>
        <rect x={shape.capsule.x} y="3" width={shape.capsule.width} height={shape.capsule.height} fill={c.capsule} />
        <rect x={shape.capsule.x} y={3 + shape.capsule.height - 2.2} width={shape.capsule.width} height="1" fill="#000" opacity="0.18" />
        <rect x={label.x} y={label.y} width={label.width} height={label.height} className="drawn-label" />
        <rect x={label.x} y={label.y + 3} width={label.width} height="0.5" fill={c.capsule} opacity="0.7" />
        <rect x={label.x} y={label.y + label.height - 3.5} width={label.width} height="0.5" fill={c.capsule} opacity="0.7" />
      </g>
      {over && <Line text={over.toUpperCase()} x={mid} y={label.y + 11} size={3.3} width={inner} caps className="drawn-over" />}
      {lines.map((l, i) => (
        <Line key={i} text={l} x={mid} y={titleTop + i * titleSize * 1.08} size={titleSize} width={inner} className="drawn-title" />
      ))}
      {vintage && <Line text={vintage} x={mid} y={label.y + label.height - 8} size={4.4} width={inner} className="drawn-vintage" />}
    </svg>
  );
}
