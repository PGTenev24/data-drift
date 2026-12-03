import { describe, expect, it } from 'vitest';
import { formatDistance, matchesQuery, nearestZone, normalizeSearch, zoneShortLabel } from '@/components/zone/labels';
import type { ZoneGeometry } from '@/types/geo';

const sq = (lng: number, lat: number, s = 0.002): ZoneGeometry => ({
  type: 'Polygon',
  coordinates: [[[lng, lat], [lng + s, lat], [lng + s, lat + s], [lng, lat + s], [lng, lat]]],
});

describe('етикети', () => {
  it('кратко име, после пълното', () => {
    expect(zoneShortLabel({ name: 'Синя зона – Подзона 3', nameEn: null, shortName: 'Синя 3', shortNameEn: 'Blue 3' }, 'bg')).toBe('Синя 3');
    expect(zoneShortLabel({ name: 'Синя зона – Подзона 3', nameEn: null, shortName: 'Синя 3', shortNameEn: 'Blue 3' }, 'en')).toBe('Blue 3');
    expect(zoneShortLabel({ name: 'Синя зона', nameEn: 'Blue zone', shortName: null }, 'en')).toBe('Blue zone');
    expect(zoneShortLabel({ name: 'Синя зона', nameEn: null }, 'bg')).toBe('Синя зона');
  });
});

describe('търсене', () => {
  it('без регистър и диакритики, кирилица ≈ латиница', () => {
    expect(normalizeSearch('Зелена')).toBe(normalizeSearch('ZELENA'));
    expect(matchesQuery(['Зелена зона – Подзона 2', 'Зелена 2', 'Лазур'], 'зелена')).toBe(true);
    expect(matchesQuery(['Зелена зона – Подзона 2', 'Лазур'], 'лазур зелена')).toBe(true);
    expect(matchesQuery(['Синя зона'], 'зелена')).toBe(false);
    expect(matchesQuery(['Синя зона'], '  ')).toBe(true);
    expect(normalizeSearch('Café')).toBe('cafe');
  });
});

describe('най-близка зона', () => {
  const near = { id: 'a', polygon: sq(27.46, 42.5) };
  const far = { id: 'b', polygon: sq(27.5, 42.5) };
  const off = { id: 'c', polygon: sq(27.4605, 42.5), isActive: false };
  it('по ръба на многоъгълника; неактивните се пропускат', () => {
    const p = { lat: 42.501, lng: 27.457 }; // ~250 м западно от „a“
    const r = nearestZone([far, off, near], p)!;
    expect(r.zone.id).toBe('a');
    expect(r.meters).toBeGreaterThan(200);
    expect(r.meters).toBeLessThan(300);
  });
  it('вътре в зона → 0 м; без зони → null', () => {
    expect(nearestZone([near], { lat: 42.501, lng: 27.461 })!.meters).toBe(0);
    expect(nearestZone([], { lat: 1, lng: 1 })).toBeNull();
  });
});

describe('разстояние', () => {
  it('метри и километри', () => {
    expect(formatDistance(84, 'bg')).toBe('80 м');
    expect(formatDistance(3, 'bg')).toBe('10 м');
    expect(formatDistance(1340, 'bg')).toContain('км');
    expect(formatDistance(1340, 'en')).toBe('1.3 km');
  });
});
