import type { PlateRegionCode } from '@/types/domain';

/** Кирилски букви, които се срещат в българските номера → латински двойници. */
const CYR_TO_LAT: Record<string, string> = {
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X',
};

export const BG_REGION_CODES: readonly PlateRegionCode[] = [
  'E', 'A', 'B', 'BT', 'BH', 'BP', 'EB', 'TX', 'K', 'KH', 'OB', 'M', 'PA', 'PK', 'EH',
  'PB', 'PP', 'P', 'CC', 'CH', 'CM', 'C', 'CA', 'CB', 'CO', 'CT', 'T', 'X', 'H', 'Y',
];

// Двубуквените кодове са първи, за да се хванат преди еднобуквените (CB, не C+B).
const REGION_ALT = [...BG_REGION_CODES].sort((a, b) => b.length - a.length).join('|');
const BG_PLATE_RE = new RegExp(`^(${REGION_ALT})(\\d{4})([ABEKMHOPCTYX]{1,2})$`);
const FOREIGN_PLATE_RE = /^[A-Z0-9]{2,10}$/;

/** „СВ 1234 АВ“, „cb-1234-ab“ → „CB1234AB“. */
export function normalizePlate(input: string): string {
  return input
    .toUpperCase()
    // Разделители: интервал, тире, точка, „·“ и типографските тирета/минус от копиран текст и телефонни клавиатури (– — −).
    .replace(/[\s\-.·\u2013\u2014\u2212]/g, '')
    .replace(/[АВЕКМНОРСТУХ]/g, (ch) => CYR_TO_LAT[ch] ?? ch);
}

export interface BgPlateParts {
  region: PlateRegionCode;
  digits: string;
  series: string;
}

export function parseBgPlate(normalized: string): BgPlateParts | null {
  const m = BG_PLATE_RE.exec(normalized);
  if (!m) return null;
  return { region: m[1] as PlateRegionCode, digits: m[2], series: m[3] };
}

export const isValidBgPlate = (normalized: string) => parseBgPlate(normalized) !== null;
export const isValidForeignPlate = (normalized: string) => FOREIGN_PLATE_RE.test(normalized);

export type PlateCheck = { ok: true; plate: string } | { ok: false; plate: string };

/** Нормализира и проверява номер. Чуждите номера имат по-свободна проверка. */
export function checkPlate(input: string, isForeign = false): PlateCheck {
  const plate = normalizePlate(input);
  const ok = isForeign ? isValidForeignPlate(plate) : isValidBgPlate(plate);
  return { ok, plate };
}

/**
 * Проверка за контрольора: приема и български, и чужд номер, защото шофьорите могат да
 * добавят и двата вида. Същото правило ползват екранът и сървърът.
 */
export function checkAnyPlate(input: string): PlateCheck {
  const plate = normalizePlate(input);
  return { ok: isValidBgPlate(plate) || isValidForeignPlate(plate), plate };
}

/** „CB1234AB“ → „CB 1234 AB“. Чужди или непознати номера се връщат както са. */
export function formatPlate(plate: string): string {
  const parts = parseBgPlate(plate);
  return parts ? `${parts.region} ${parts.digits} ${parts.series}` : plate;
}
