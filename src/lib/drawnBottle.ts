import type { Wine, WineStyle } from '../types';

/**
 * The drawn bottle shown when a wine has no photo: the bottle shape its region uses, glass and
 * capsule coloured for its style, and a plain label with producer, wine and vintage.
 */

export type BottleShape = 'bordeaux' | 'burgundy' | 'albeisa' | 'flute' | 'champagne';

export type DrawnWine = Pick<Wine, 'producer' | 'name' | 'vintage' | 'style' | 'region' | 'country' | 'grapes'>;

const has = (text: string, words: string[]) => words.some((w) => text.includes(w));

const PIEDMONT = ['barolo', 'barbaresco', 'nebbiolo', 'langhe', 'roero', "d'alba", 'piemonte', 'piedmont', 'gattinara', 'ghemme', 'bramaterra', 'valtellina'];
const FLUTE = ['riesling', 'alsace', 'mosel', 'rheingau', 'rheinhessen', 'pfalz', 'nahe', 'gewurz', 'gewürz', 'wachau', 'kamptal', 'kremstal', 'germany', 'austria', 'grüner', 'gruner'];
const SLOPED_GRAPES = ['pinot noir', 'chardonnay', 'gamay', 'syrah', 'shiraz', 'grenache', 'garnacha', 'mourvèdre', 'mourvedre', 'viognier', 'chenin', 'cinsault', 'poulsard', 'trousseau', 'savagnin', 'aligoté', 'aligote'];
const SLOPED_PLACES = [
  'burgund', 'bourgogne', 'chablis', 'beaujolais', 'rhône', 'rhone', 'loire', 'sancerre', 'jura', 'savoie', 'oregon', 'willamette', 'sonoma coast',
  'côte', 'cote', 'montrachet', 'meursault', 'chambolle', 'gevrey', 'vosne', 'nuits', 'volnay', 'pommard', 'beaune', 'santenay', 'aubin', 'morey',
  'corton', 'savigny', 'pernand', 'rully', 'mercurey', 'givry', 'mâcon', 'macon', 'pouilly', 'marsannay', 'fixin', 'monthélie', 'monthelie', 'auxey',
  'ladoix', 'blagny', 'châteauneuf', 'chateauneuf', 'hermitage', 'cornas', 'gigondas', 'vacqueyras', 'saint-joseph', 'crozes', 'morgon', 'fleurie',
];

/** The shape this wine's bottle most likely has. */
export function bottleShape(w: DrawnWine): BottleShape {
  if (w.style === 'sparkling') return 'champagne';
  const place = [w.region, w.country, w.name].join(' ').toLowerCase();
  const grapes = w.grapes.join(' ').toLowerCase();
  if (has(place, PIEDMONT) || has(grapes, ['nebbiolo'])) return 'albeisa';
  if (has(place, FLUTE) || has(grapes, ['riesling', 'gewurz', 'gewürz', 'grüner', 'gruner'])) return 'flute';
  if (has(place, SLOPED_PLACES) || has(grapes, SLOPED_GRAPES)) return 'burgundy';
  return 'bordeaux';
}

export interface BottleColors {
  glass: string;
  /** The sheen down the bottle's left side. */
  shine: string;
  capsule: string;
}

const COLORS: Record<WineStyle | 'unknown', BottleColors> = {
  red: { glass: '#26301f', shine: '#56644a', capsule: '#7a1f35' },
  white: { glass: '#6f7a3c', shine: '#aab577', capsule: '#c4a056' },
  rose: { glass: '#e2a99a', shine: '#f6d9cf', capsule: '#c9787a' },
  sparkling: { glass: '#2c3826', shine: '#5c6a50', capsule: '#c4a056' },
  orange: { glass: '#b8772f', shine: '#e2b06c', capsule: '#8a4f22' },
  dessert: { glass: '#a8742a', shine: '#dcae60', capsule: '#6e4420' },
  fortified: { glass: '#2a1c17', shine: '#5a4034', capsule: '#5f1628' },
  unknown: { glass: '#3a3a31', shine: '#6a6a5c', capsule: '#6b5a4a' },
};

export const bottleColors = (style: WineStyle | null): BottleColors => COLORS[style ?? 'unknown'];

/**
 * Split text into at most `max` lines of about `perLine` characters, keeping words whole; the
 * last line ends in "…" when the text doesn't fit.
 */
export function labelLines(text: string, perLine: number, max = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (next.length <= perLine || !line) {
      line = next;
      continue;
    }
    if (lines.length === max - 1) {
      lines.push(`${line} ${words.slice(i).join(' ')}`);
      line = '';
      break;
    }
    lines.push(line);
    line = words[i];
  }
  if (line) lines.push(line);
  if (lines.length === max && lines[max - 1].length > perLine * 1.35) {
    lines[max - 1] = `${lines[max - 1].slice(0, Math.round(perLine * 1.3)).trimEnd()}…`;
  }
  return lines;
}

/** What the label says: a small line above (producer), the big line(s), and the vintage. */
export function labelText(w: DrawnWine): { over: string; title: string; vintage: string } {
  const producer = w.producer.trim();
  const name = w.name.trim();
  return {
    over: name ? producer : '',
    title: name || producer || w.region.trim() || 'Wine',
    vintage: w.vintage === null ? '' : String(w.vintage),
  };
}
