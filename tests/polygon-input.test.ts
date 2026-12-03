import { describe, expect, it } from 'vitest';
import { formatPolygonInput, parsePolygonInput } from '@/lib/polygon-input';

const square = '{"type":"Polygon","coordinates":[[[27.47,42.49],[27.48,42.49],[27.48,42.5],[27.47,42.5],[27.47,42.49]]]}';

describe('parsePolygonInput', () => {
  it('приема правилен полигон', () => {
    const r = parsePolygonInput(square);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.polygon.coordinates[0]).toHaveLength(5);
  });
  it('приема и GeoJSON Feature', () => {
    expect(parsePolygonInput(`{"type":"Feature","properties":{},"geometry":${square}}`).ok).toBe(true);
  });
  it('маха височината и закръгля до 6 знака', () => {
    const r = parsePolygonInput(
      '{"type":"Polygon","coordinates":[[[27.4700001,42.49,10],[27.48,42.49,10],[27.48,42.5,10],[27.4700001,42.49,10]]]}',
    );
    expect(r.ok && r.polygon.coordinates[0][0]).toEqual([27.47, 42.49]);
  });
  it.each([
    ['не е JSON', '{type: Polygon', 'badJson'],
    ['не е полигон', '{"type":"Point","coordinates":[27.47,42.49]}', 'notPolygon'],
    ['празни координати', '{"type":"Polygon","coordinates":[]}', 'notPolygon'],
    ['нечислови координати', '{"type":"Polygon","coordinates":[[["a","b"]]]}', 'notPolygon'],
    ['незатворен', '{"type":"Polygon","coordinates":[[[27.47,42.49],[27.48,42.49],[27.48,42.5]]]}', 'notClosed'],
    ['под 3 точки', '{"type":"Polygon","coordinates":[[[27.47,42.49],[27.48,42.49],[27.47,42.49]]]}', 'tooFewPoints'],
    [
      'самопресичане',
      '{"type":"Polygon","coordinates":[[[27.47,42.49],[27.48,42.5],[27.48,42.49],[27.47,42.5],[27.47,42.49]]]}',
      'selfIntersecting',
    ],
  ])('%s → %s', (_name, text, error) => {
    const r = parsePolygonInput(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe(error);
  });
});

describe('formatPolygonInput', () => {
  it('празно без полигон; иначе се чете обратно същото', () => {
    expect(formatPolygonInput(null)).toBe('');
    const r = parsePolygonInput(square);
    if (!r.ok) throw new Error('bad fixture');
    const again = parsePolygonInput(formatPolygonInput(r.polygon));
    expect(again.ok && again.polygon).toEqual(r.polygon);
  });
});
