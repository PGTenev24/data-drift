import { describe, expect, it } from 'vitest';
import { statusAfterEdit, type VerifiedFields } from '@/lib/zone-status';

const base = (): VerifiedFields => ({
  priceCentsPerHour: 200,
  schedule: {
    timeZone: 'Europe/Sofia',
    weekly: { mon: [{ from: '08:30', to: '19:30' }], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    freeOnPublicHolidays: true,
    extraFreeDates: [],
  },
  supportsSms: true,
  sms: { number: '1302', format: '{plate}', minutesPerMessage: 60 },
  polygon: { type: 'Polygon', coordinates: [[[27, 42], [27.1, 42], [27.1, 42.1], [27, 42]]] },
});

const status = (patch: Partial<VerifiedFields>, cur: 'OFFICIAL' | 'DEMO' = 'OFFICIAL') =>
  statusAfterEdit(cur, base(), { ...base(), ...patch });

describe('statusAfterEdit', () => {
  it('без промяна остава OFFICIAL', () => expect(status({})).toBe('OFFICIAL'));
  it('цена → DEMO', () => expect(status({ priceCentsPerHour: 250 })).toBe('DEMO'));
  it('работно време → DEMO', () => {
    const s = base().schedule as { weekly: Record<string, unknown> };
    expect(status({ schedule: { ...s, weekly: { ...s.weekly, mon: [{ from: '09:00', to: '19:30' }] } } })).toBe('DEMO');
  });
  it('флаг за празници → DEMO', () => {
    expect(status({ schedule: { ...(base().schedule as object), freeOnPublicHolidays: false } })).toBe('DEMO');
  });
  it('друг ред на ключовете в графика не е промяна', () => {
    const s = base().schedule as Record<string, unknown>;
    expect(status({ schedule: Object.fromEntries(Object.entries(s).reverse()) })).toBe('OFFICIAL');
  });
  it('липсващи seasons == празни seasons', () => {
    expect(status({ schedule: { ...(base().schedule as object), seasons: [] } })).toBe('OFFICIAL');
  });
  it('изтрити seasons са промяна', () => {
    const cur = { ...base(), schedule: { ...(base().schedule as object), seasons: [{ from: '06-01', to: '09-30', weekly: {} }] } };
    expect(statusAfterEdit('OFFICIAL', cur, base())).toBe('DEMO');
  });
  it('допълнителна безплатна дата → DEMO', () => {
    expect(status({ schedule: { ...(base().schedule as object), extraFreeDates: ['2026-12-24'] } })).toBe('DEMO');
  });
  it('SMS номер → DEMO', () => expect(status({ sms: { ...base().sms!, number: '1303' } })).toBe('DEMO'));
  it('SMS формат → DEMO', () => expect(status({ sms: { ...base().sms!, format: 'X {plate}' } })).toBe('DEMO'));
  it('SMS минути → DEMO', () => expect(status({ sms: { ...base().sms!, minutesPerMessage: 30 } })).toBe('DEMO'));
  it('изключване на SMS → DEMO', () => expect(status({ supportsSms: false, sms: null })).toBe('DEMO'));
  it('включване на SMS → DEMO', () => {
    const cur = { ...base(), supportsSms: false, sms: null };
    expect(statusAfterEdit('OFFICIAL', cur, base())).toBe('DEMO');
  });
  it('SMS данни при supportsSms=false се игнорират', () => {
    const cur = { ...base(), supportsSms: false, sms: null };
    expect(statusAfterEdit('OFFICIAL', cur, { ...cur, sms: { number: '9', format: 'x', minutesPerMessage: 1 } })).toBe('OFFICIAL');
  });
  it('интервали в SMS номера не са промяна', () => {
    expect(status({ sms: { ...base().sms!, number: ' 1302 ' } })).toBe('OFFICIAL');
  });
  it('граница → DEMO', () => {
    expect(status({ polygon: { type: 'Polygon', coordinates: [[[27, 42], [27.2, 42], [27.2, 42.1], [27, 42]]] } })).toBe('DEMO');
  });
  it('същата граница, друг ред на ключовете → OFFICIAL', () => {
    expect(status({ polygon: { coordinates: (base().polygon as { coordinates: unknown }).coordinates, type: 'Polygon' } })).toBe('OFFICIAL');
  });
  it('комбинация от промени → DEMO', () => {
    expect(status({ priceCentsPerHour: 300, supportsSms: false, sms: null })).toBe('DEMO');
  });
  it('DEMO остава DEMO (и без промяна)', () => {
    expect(status({}, 'DEMO')).toBe('DEMO');
    expect(status({ priceCentsPerHour: 1 }, 'DEMO')).toBe('DEMO');
  });
});
