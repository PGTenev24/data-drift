import { describe, expect, it } from 'vitest';
import { sourceForZone, zoneSource } from '@/lib/data-sources';
import { ZONES } from '../prisma/seed-data';
import { SOFIA_ZONES } from '../prisma/zones/sofia';

describe('zoneSource', () => {
  it('Синя зона – Подзона 1..5 в София е от отворените данни на общината (Софияплан, 2020)', () => {
    for (let i = 1; i <= 5; i++) {
      const s = zoneSource('sofia', `Синя зона – Подзона ${i}`);
      expect(s.kind).toBe('public');
      expect(s.takenAt).toBe('2026-12-04');
      expect(s.url).toContain('urbandata.sofia.bg/dataset/green-and-blue-parking-zones');
    }
  });

  // Всяка зона в демо данните (всички осем града) трябва да има публичен източник с адрес —
  // ако някой преименува зона в prisma/zones/, без да обнови data-sources.ts, тестът пада.
  it('всяка зона във всички градове има източник: Бургас — официален, останалите — публичен', () => {
    // 14 официални зони в Бургас (prisma/data/burgas-zones.json) + 63 демо зони в другите седем града.
    expect(ZONES.length).toBe(77);
    for (const z of ZONES) {
      expect(zoneSource(z.municipality, z.name).kind, `${z.municipality} / ${z.name}`).toBe(z.municipality === 'burgas' ? 'official' : 'public');
      // На /sources статусът е този от базата (за Бургас — от генератора, по зона).
      const s = sourceForZone({ municipalitySlug: z.municipality, name: z.name, dataStatus: z.dataStatus });
      expect(s.dataStatus, `${z.municipality} / ${z.name}`).toBe(z.dataStatus);
      expect(s.kind, `${z.municipality} / ${z.name}`).toBe(z.dataStatus === 'OFFICIAL' ? 'official' : 'public');
      expect(s.url, z.name).toMatch(/^https:\/\//);
    }
  });

  // Всяка подзона в демо данните за София трябва да е свързана с публичния източник —
  // иначе страницата „Източници на данни“ би я показала като добавена от администратор.
  it('всички подзони на София (сини и зелени) имат публичен източник', () => {
    expect(SOFIA_ZONES.length).toBe(38);
    for (const z of SOFIA_ZONES) {
      const s = zoneSource('sofia', z.name);
      expect(s.kind, z.name).toBe('public');
      expect(s.url).toContain('urbandata.sofia.bg/dataset/green-and-blue-parking-zones');
    }
    expect(zoneSource('sofia', 'Зелена зона – Подзона 26 (част 4)').dataDate).toBe('2020');
  });

  it('същото име в друга община не наследява източника на София', () => {
    expect(zoneSource('varna', 'Синя зона – Подзона 1').url).not.toContain('urbandata.sofia.bg');
    expect(zoneSource('ruse', 'Синя зона – Подзона 1').kind).toBe('admin');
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
      expect(s.verifiedAt).toBe('2026-12-03');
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
