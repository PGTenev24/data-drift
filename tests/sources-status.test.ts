import { describe, expect, it } from 'vitest';
import { sourceForZone } from '@/lib/data-sources';

const burgas = (dataStatus: 'OFFICIAL' | 'DEMO', name = 'Синя зона – Подзона 1') =>
  sourceForZone({ municipalitySlug: 'burgas', name, dataStatus });

describe('sourceForZone', () => {
  it('OFFICIAL зона в Бургас → официален източник, сверено, връзки', () => {
    const s = burgas('OFFICIAL');
    expect(s.kind).toBe('official');
    expect(s.dataStatus).toBe('OFFICIAL');
    expect(s.links.length).toBeGreaterThan(0);
    expect(s.verifiedAt).not.toBeNull();
  });
  it('DEMO зона със същото име → никога официална', () => {
    const s = burgas('DEMO');
    expect(s.kind).not.toBe('official');
    expect(s.dataStatus).toBe('DEMO');
    expect(s.verifiedAt).toBeNull();
    expect(s.officialAsOf).toBeNull();
    expect(s.links).toEqual([]);
    expect(s.notes).toEqual([]);
    expect(s.url).toBeNull();
  });
  it('нова DEMO зона с чуждо име → DEMO', () => {
    const s = burgas('DEMO', 'Нова зона');
    expect(s.dataStatus).toBe('DEMO');
    expect(s.kind).toBe('admin');
  });
  it('OFFICIAL по базата, но непознато име → официален без връзки', () => {
    const s = burgas('OFFICIAL', 'Нова зона');
    expect(s.dataStatus).toBe('OFFICIAL');
    expect(s.verifiedAt).toBeNull();
    expect(s.links).toEqual([]);
  });
  it('публична демо зона в друг град остава DEMO', () => {
    const s = sourceForZone({ municipalitySlug: 'varna', name: 'Синя зона – Подзона 1', dataStatus: 'DEMO' });
    expect(s.kind).toBe('public');
    expect(s.dataStatus).toBe('DEMO');
  });
});
