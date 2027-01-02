// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { bottleShape, labelLines, labelText, type DrawnWine } from './drawnBottle';

const w = (o: Partial<DrawnWine>): DrawnWine => ({ producer: '', name: '', vintage: null, style: 'red', region: '', country: '', grapes: [], ...o });

describe('drawn bottle', () => {
  it('picks the bottle shape from the region, grapes and style', () => {
    expect(bottleShape(w({ region: 'Pauillac', country: 'France', grapes: ['Cabernet Sauvignon'] }))).toBe('bordeaux');
    expect(bottleShape(w({ region: 'Chassagne-Montrachet', style: 'white' }))).toBe('burgundy');
    expect(bottleShape(w({ region: 'Lodi', grapes: ['Cinsault'] }))).toBe('burgundy');
    expect(bottleShape(w({ region: 'Barolo', country: 'Italy' }))).toBe('albeisa');
    expect(bottleShape(w({ region: 'Mosel', style: 'white' }))).toBe('flute');
    expect(bottleShape(w({ region: 'Champagne', style: 'sparkling' }))).toBe('champagne');
    expect(bottleShape(w({ region: 'Bolgheri Sassicaia', grapes: ['Cabernet Sauvignon', 'Cabernet Franc'] }))).toBe('bordeaux');
  });

  it('wraps the wine name onto two lines at most', () => {
    expect(labelLines('Meursault', 12)).toEqual(['Meursault']);
    expect(labelLines('Puligny-Montrachet 1er Cru La Garenne', 14)).toEqual(['Puligny-Montrachet', '1er Cru La Garenne']);
    const long = labelLines('Vosne-Romanée Premier Cru Les Beaux Monts Vieilles Vignes Cuvée Spéciale', 12);
    expect(long).toHaveLength(2);
    expect(long[1].endsWith('…')).toBe(true);
  });

  it('puts the producer above the wine, or makes it the title when there is no wine name', () => {
    expect(labelText(w({ producer: 'Domaine Roulot', name: 'Meursault', vintage: 2022 }))).toEqual({ over: 'Domaine Roulot', title: 'Meursault', vintage: '2022' });
    expect(labelText(w({ producer: 'Sassicaia' }))).toEqual({ over: '', title: 'Sassicaia', vintage: '' });
    expect(labelText(w({ region: 'Ladoix', vintage: 'NV' })).title).toBe('Ladoix');
  });
});
