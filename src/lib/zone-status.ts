/**
 * Кога една сверена (OFFICIAL) зона става ДЕМО след редакция.
 * Статусът идва само от полето dataStatus в базата, никога от името на зоната.
 * Чиста логика — ползва се и от сървъра (admin.ts), и от формата в браузъра.
 */

export type ZoneDataStatus = 'OFFICIAL' | 'DEMO';

/** Полетата, които влизат в сверяването с официалния източник. */
export interface VerifiedFields {
  priceCentsPerHour: number;
  /** Работно време, празници, сезони, допълнителни безплатни дати. */
  schedule: unknown;
  supportsSms: boolean;
  /** Само ако supportsSms; иначе се игнорира. */
  sms: { number: string; format: string; minutesPerMessage: number } | null;
  /** GeoJSON граница. */
  polygon: unknown;
}

/** Стабилен низ: ключовете на обектите са подредени, undefined полетата се пропускат. */
function canon(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canon).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canon(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function normSchedule(s: unknown): unknown {
  if (!s || typeof s !== 'object') return s;
  const o = s as Record<string, unknown>;
  return { ...o, seasons: o.seasons ?? [], extraFreeDates: o.extraFreeDates ?? [] };
}

function normSms(f: VerifiedFields) {
  if (!f.supportsSms || !f.sms) return null;
  return { number: f.sms.number.trim(), format: f.sms.format.trim(), minutesPerMessage: f.sms.minutesPerMessage };
}

/** Кои от сверяваните полета са различни (по стойност, не по форматиране). */
export function changedVerifiedFields(a: VerifiedFields, b: VerifiedFields): string[] {
  const out: string[] = [];
  if (a.priceCentsPerHour !== b.priceCentsPerHour) out.push('price');
  if (canon(normSchedule(a.schedule)) !== canon(normSchedule(b.schedule))) out.push('schedule');
  if (a.supportsSms !== b.supportsSms) out.push('supportsSms');
  if (canon(normSms(a)) !== canon(normSms(b))) out.push('sms');
  if (canon(a.polygon) !== canon(b.polygon)) out.push('polygon');
  return out;
}

/**
 * Статусът след редакция. DEMO си остава DEMO; OFFICIAL става DEMO само ако се променят
 * цена, работно време, SMS настройки или граница. isActive, име и цвят не го променят.
 */
export function statusAfterEdit(
  currentStatus: ZoneDataStatus,
  current: VerifiedFields,
  next: VerifiedFields,
): ZoneDataStatus {
  if (currentStatus !== 'OFFICIAL') return 'DEMO';
  return changedVerifiedFields(current, next).length > 0 ? 'DEMO' : 'OFFICIAL';
}
