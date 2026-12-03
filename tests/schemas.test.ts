import { describe, expect, it } from 'vitest';
import { ZONES } from '../prisma/seed-data';
import { extendSessionSchema, registerSchema, zoneInputSchema } from '@/lib/schemas';

/** Събира всички съобщения за грешки (и от вложени обединения). */
function messages(issues: readonly unknown[]): string[] {
  const out: string[] = [];
  for (const raw of issues) {
    const issue = raw as { message?: string; errors?: unknown[][] };
    if (issue.message) out.push(issue.message);
    for (const group of issue.errors ?? []) out.push(...messages(group));
  }
  return out;
}

const errorsOf = (schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: unknown[] } } }, value: unknown) => {
  const result = schema.safeParse(value);
  return result.success ? [] : messages(result.error?.issues ?? []);
};

const blue = ZONES.find((z) => z.municipality === 'sofia')!;
const validZone = () => ({
  name: 'Синя зона',
  nameEn: 'Blue zone',
  color: 'blue',
  polygon: { type: 'Polygon' as const, coordinates: [blue.ring.map((p) => [...p])] },
  priceCentsPerHour: 200,
  maxMinutes: 120,
  stepMinutes: 30,
  schedule: structuredClone(blue.schedule),
  supportsSms: true,
  supportsDirect: true,
  sms: { number: '1901', format: '{plate}', minutesPerMessage: 60 },
  isActive: true,
});

type ZoneInput = ReturnType<typeof validZone>;

/** Валидна зона с промяна на едно или повече полета. */
const zoneWith = (patch: Partial<Record<keyof ZoneInput, unknown>>) => ({ ...validZone(), ...patch });

describe('zoneInputSchema', () => {
  it('accepts a valid zone', () => {
    const result = zoneInputSchema.safeParse(validZone());
    expect(result.success).toBe(true);
  });

  it('accepts a zone without SMS if there is card payment', () => {
    expect(zoneInputSchema.safeParse(zoneWith({ supportsSms: false, sms: null })).success).toBe(true);
  });

  it('accepts a MultiPolygon', () => {
    const polygon = { type: 'MultiPolygon', coordinates: [[blue.ring.map((p) => [...p])]] };
    expect(zoneInputSchema.safeParse(zoneWith({ polygon })).success).toBe(true);
  });

  it('rejects an unclosed ring', () => {
    const ring = blue.ring.slice(0, -1).map((p) => [...p]);
    expect(errorsOf(zoneInputSchema, zoneWith({ polygon: { type: 'Polygon', coordinates: [ring] } }))).toContain('invalidPolygon');
  });

  it('rejects a ring with fewer than 4 points', () => {
    const ring = [[23.3, 42.7], [23.31, 42.7], [23.3, 42.7]];
    expect(errorsOf(zoneInputSchema, zoneWith({ polygon: { type: 'Polygon', coordinates: [ring] } }))).toContain('invalidPolygon');
  });

  it('rejects a point outside Bulgaria', () => {
    const ring = [[2.3, 48.8], [2.4, 48.8], [2.4, 48.9], [2.3, 48.8]];
    expect(errorsOf(zoneInputSchema, zoneWith({ polygon: { type: 'Polygon', coordinates: [ring] } }))).toContain('invalidPolygon');
  });

  it("rejects the hour '25:00'", () => {
    const schedule = validZone().schedule;
    schedule.weekly.mon = [{ from: '08:30', to: '25:00' }];
    expect(errorsOf(zoneInputSchema, zoneWith({ schedule }))).toContain('invalidSchedule');
  });

  it('rejects from >= to', () => {
    const schedule = validZone().schedule;
    schedule.weekly.mon = [{ from: '19:30', to: '08:30' }];
    expect(errorsOf(zoneInputSchema, zoneWith({ schedule }))).toContain('invalidSchedule');
    schedule.weekly.mon = [{ from: '10:00', to: '10:00' }];
    expect(errorsOf(zoneInputSchema, zoneWith({ schedule }))).toContain('invalidSchedule');
  });

  it('rejects overlapping intervals', () => {
    const schedule = validZone().schedule;
    schedule.weekly.mon = [{ from: '08:00', to: '12:00' }, { from: '11:00', to: '15:00' }];
    expect(errorsOf(zoneInputSchema, zoneWith({ schedule }))).toContain('invalidSchedule');
  });

  it('accepts adjacent intervals and 24:00 as an end', () => {
    const schedule = validZone().schedule;
    schedule.weekly.mon = [{ from: '08:00', to: '12:00' }, { from: '12:00', to: '24:00' }];
    expect(zoneInputSchema.safeParse(zoneWith({ schedule })).success).toBe(true);
  });

  it('rejects a step of 20', () => {
    expect(errorsOf(zoneInputSchema, zoneWith({ stepMinutes: 20 }))).toContain('invalidChoice');
  });

  it('rejects maxMinutes that is not a multiple of the step', () => {
    expect(errorsOf(zoneInputSchema, zoneWith({ maxMinutes: 100, stepMinutes: 30 }))).toContain('invalidNumber');
  });

  it('rejects a zone with neither card nor SMS (noMethod)', () => {
    expect(
      errorsOf(zoneInputSchema, zoneWith({ supportsSms: false, supportsDirect: false, sms: null })),
    ).toContain('noMethod');
  });

  it('rejects SMS without a number (smsRequired)', () => {
    expect(errorsOf(zoneInputSchema, zoneWith({ supportsSms: true, sms: null }))).toContain('smsRequired');
  });

  it('rejects an SMS format without {plate} (smsRequired)', () => {
    const sms = { number: '1901', format: 'PARK', minutesPerMessage: 60 };
    expect(errorsOf(zoneInputSchema, zoneWith({ sms }))).toContain('smsRequired');
  });

  it('rejects a wrong SMS number', () => {
    const sms = { number: '12', format: '{plate}', minutesPerMessage: 60 };
    expect(errorsOf(zoneInputSchema, zoneWith({ sms }))).toContain('invalidNumber');
  });

  it('rejects an empty name and an unknown color', () => {
    expect(errorsOf(zoneInputSchema, zoneWith({ name: '  ' }))).toContain('required');
    expect(errorsOf(zoneInputSchema, zoneWith({ color: 'pink' }))).toContain('invalidChoice');
  });
});

describe('registerSchema', () => {
  const valid = { email: 'ivan@example.com', password: 'secret123', name: 'Иван' };

  it('accepts valid data', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects a short password', () => {
    expect(errorsOf(registerSchema, { ...valid, password: '1234567' })).toContain('passwordTooShort');
  });

  it('rejects a bad email', () => {
    expect(errorsOf(registerSchema, { ...valid, email: 'not-an-email' })).toContain('invalidEmail');
    expect(errorsOf(registerSchema, { ...valid, email: '' })).toContain('invalidEmail');
  });

  it('lowercases and trims the email', () => {
    const result = registerSchema.parse({ ...valid, email: '  Ivan@Example.COM ' });
    expect(result.email).toBe('ivan@example.com');
  });
});

// Удължаването не приема начин на плащане — той е винаги този на паркирането.
describe('extendSessionSchema', () => {
  it('drops a payment method sent by the client', () => {
    const parsed = extendSessionSchema.parse({ minutes: 30, method: 'SMS', idempotencyKey: 'key-12345678' });
    expect(parsed).toEqual({ minutes: 30, idempotencyKey: 'key-12345678' });
  });
});
