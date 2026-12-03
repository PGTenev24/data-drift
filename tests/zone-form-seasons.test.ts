import { describe, expect, it } from 'vitest';
import { buildInput, formFromZone } from '@/components/admin/zoneForm';
import { statusAfterEdit } from '@/lib/zone-status';
import type { ZoneDTO } from '@/types/domain';
import type { ZoneSchedule } from '@/types/schedule';

const r = (from: string, to: string) => [{ from, to }] as ZoneSchedule['weekly']['mon'];
const winter = r('09:00', '19:00');
const summer = r('11:00', '20:00');

// Зелената зона в Бургас: зимен график + летен сезон (01.05–30.09), официална.
const schedule: ZoneSchedule = {
  timeZone: 'Europe/Sofia',
  weekly: { mon: winter, tue: winter, wed: winter, thu: winter, fri: winter, sat: [], sun: [] },
  freeOnPublicHolidays: true,
  extraFreeDates: [],
  seasons: [
    { from: '05-01', to: '09-30', weekly: { mon: summer, tue: summer, wed: summer, thu: summer, fri: summer, sat: summer, sun: summer } },
  ],
} as ZoneSchedule;

const zone = {
  id: 'z1',
  name: 'Зелена зона – Подзона 1',
  nameEn: 'Green zone – Subzone 1',
  color: 'green',
  polygon: { type: 'Polygon', coordinates: [[[27.47, 42.49], [27.48, 42.49], [27.48, 42.5], [27.47, 42.49]]] },
  priceCentsPerHour: 100,
  stepMinutes: 60,
  maxMinutes: 240,
  schedule,
  supportsSms: true,
  supportsDirect: true,
  sms: { number: '1357', format: '{plate}', minutesPerMessage: 60 },
  isActive: true,
  dataStatus: 'OFFICIAL',
} as unknown as ZoneDTO;

const verified = (x: { priceCentsPerHour: number; schedule: unknown; supportsSms: boolean; sms: unknown; polygon: unknown }) => ({
  priceCentsPerHour: x.priceCentsPerHour,
  schedule: x.schedule,
  supportsSms: x.supportsSms,
  sms: x.sms as { number: string; format: string; minutesPerMessage: number } | null,
  polygon: x.polygon,
});

describe('zone editor keeps schedule seasons', () => {
  it('saving without touching the schedule keeps the summer season', () => {
    const input = buildInput(formFromZone(zone));
    expect(input.schedule.seasons).toEqual(schedule.seasons);
  });

  it('renaming or deactivating an OFFICIAL zone with seasons does not downgrade it to DEMO', () => {
    const form = { ...formFromZone(zone), name: 'Ново име', active: false };
    expect(statusAfterEdit('OFFICIAL', verified(zone), verified(buildInput(form)))).toBe('OFFICIAL');
  });

  it('a zone without seasons gets no seasons key', () => {
    const plain = { ...zone, schedule: { ...schedule, seasons: undefined } } as ZoneDTO;
    expect('seasons' in buildInput(formFromZone(plain)).schedule).toBe(false);
  });
});
