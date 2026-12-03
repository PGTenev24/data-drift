import { describe, expect, it } from 'vitest';
import { zoneSource } from '@/lib/data-sources';
import { ZONES } from '../prisma/seed-data';
import { SOFIA_ZONES } from '../prisma/zones/sofia';

describe('zoneSource', () => {
  it('Синя зона – Подзона 1..5 в София е от публичната ArcGIS карта', () => {
    for (let i = 1; i <= 5; i++) {
      const s = zoneSource('sofia', `Синя зона – Подзона ${i}`);
      expect(s.kind).toBe('public');
      expect(s.takenAt).toBe('2026-12-01');
      expect(s.url).toContain('b9250350ba9044b3b0b376d01d620db2');
    }
  });

  // Всяка зона в демо данните (всички осем града) трябва да има публичен източник с адрес —
  // ако някой преименува зона в prisma/zones/, без да обнови data-sources.ts, тестът пада.
  it('всяка демо зона във всички градове има публичен източник', () => {
    expect(ZONES.length).toBe(82);
    for (const z of ZONES) {
      const s = zoneSource(z.municipality, z.name);
      expect(s.kind, `${z.municipality} / ${z.name}`).toBe('public');
      expect(s.url, z.name).toMatch(/^https:\/\//);
    }
  });

  // Всяка подзона в демо данните за София трябва да е свързана с публичния източник —
  // иначе страницата „Източници на данни“ би я показала като добавена от администратор.
  it('всички подзони на София (сини и зелени) имат публичен източник', () => {
    expect(SOFIA_ZONES.length).toBe(46);
    for (const z of SOFIA_ZONES) {
      const s = zoneSource('sofia', z.name);
      expect(s.kind, z.name).toBe('public');
      expect(s.url).toContain('b9250350ba9044b3b0b376d01d620db2');
    }
    expect(zoneSource('sofia', 'Зелена зона – Подзона 26 (част 4)').dataDate).toBe('2014–2018');
  });

  it('същото име в друга община не наследява източника на София', () => {
    expect(zoneSource('varna', 'Синя зона – Подзона 1').url).not.toContain('b9250350ba9044b3b0b376d01d620db2');
    expect(zoneSource('ruse', 'Синя зона – Подзона 1').kind).toBe('admin');
  });

  it('непозната (администраторска) зона пада на резервния вариант', () => {
    const s = zoneSource('sofia', 'Нова зона');
    expect(s.kind).toBe('admin');
    expect(s.takenAt).toBeNull();
  });
});
