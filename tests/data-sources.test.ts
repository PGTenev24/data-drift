import { describe, expect, it } from 'vitest';
import { zoneSource } from '@/lib/data-sources';

describe('zoneSource', () => {
  it('Синя зона – Подзона 1..5 в София е от публичната ArcGIS карта', () => {
    for (let i = 1; i <= 5; i++) {
      const s = zoneSource('sofia', `Синя зона – Подзона ${i}`);
      expect(s.kind).toBe('public');
      expect(s.takenAt).toBe('2026-12-01');
      expect(s.url).toContain('b9250350ba9044b3b0b376d01d620db2');
    }
  });

  it('измислените демо зони са означени като такива и нямат източник', () => {
    const s = zoneSource('plovdiv', 'Синя зона');
    expect(s.kind).toBe('invented');
    expect(s.url).toBeNull();
    expect(zoneSource('sofia', 'Зелена зона – Лозенец').kind).toBe('invented');
  });

  it('същото име в друга община не наследява източника на София', () => {
    expect(zoneSource('varna', 'Синя зона – Подзона 1').kind).toBe('admin');
  });

  it('Бургас: 14 зони с официален източник, цена/часове/SMS от общината', () => {
    const names = [
      ...Array.from({ length: 9 }, (_, i) => `Синя зона – Подзона ${i + 1}`),
      ...Array.from({ length: 5 }, (_, i) => `Зелена зона – Подзона ${i + 1}`),
    ];
    for (const n of names) {
      const s = zoneSource('burgas', n);
      expect(s.kind).toBe('official');
      expect(s.dataStatus).toBe('OFFICIAL');
      expect(s.verifiedAt).toBe('2026-12-01');
      expect(s.officialAsOf).toBe('2024-05-07');
      expect(s.links.length).toBeGreaterThan(0);
      expect(s.links.every((l) => l.url.startsWith('https://www.transportburgas.bg/'))).toBe(true);
      expect(s.boundary?.bg).toContain('OpenStreetMap');
      expect(s.notes.some((x) => x.bg.includes('максимален престой'))).toBe(true);
    }
  });

  it('София и другите градове остават ДЕМО', () => {
    expect(zoneSource('sofia', 'Синя зона – Подзона 1').dataStatus).toBe('DEMO');
    expect(zoneSource('plovdiv', 'Синя зона').dataStatus).toBe('DEMO');
    expect(zoneSource('burgas', 'Жълта зона').kind).toBe('admin');
  });

  it('непозната (администраторска) зона пада на резервния вариант', () => {
    const s = zoneSource('sofia', 'Нова зона');
    expect(s.kind).toBe('admin');
    expect(s.takenAt).toBeNull();
  });
});
