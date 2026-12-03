import { describe, expect, it } from 'vitest';
import {
  BG_REGION_CODES,
  checkAnyPlate,
  checkPlate,
  formatPlate,
  isValidBgPlate,
  normalizePlate,
  parseBgPlate,
} from '@/lib/plate';

describe('normalizePlate', () => {
  it('gives the same result for Cyrillic, Latin, mixed and different separators', () => {
    expect(normalizePlate('СВ 1234 АВ')).toBe('CB1234AB');
    expect(normalizePlate('cb-1234-ab')).toBe('CB1234AB');
    expect(normalizePlate('CB1234AB')).toBe('CB1234AB');
    expect(normalizePlate('СB 1234 АB')).toBe('CB1234AB');
    expect(normalizePlate('cb.1234.ab')).toBe('CB1234AB');
    expect(normalizePlate('  св  1234  ав ')).toBe('CB1234AB');
  });

  it('strips typographic dashes and the minus sign (copied text, phone keyboards)', () => {
    expect(normalizePlate('CB–1234–AB')).toBe('CB1234AB'); // en dash
    expect(normalizePlate('CB—1234—AB')).toBe('CB1234AB'); // em dash
    expect(normalizePlate('СВ−1234−АВ')).toBe('CB1234AB'); // minus sign, Cyrillic letters
    expect(checkPlate('CB–1234–AB').ok).toBe(true);
  });

  it('converts all Cyrillic look-alike letters', () => {
    expect(normalizePlate('АВЕКМНОРСТУХ')).toBe('ABEKMHOPCTYX');
  });

  it('returns an empty string for empty input', () => {
    expect(normalizePlate('')).toBe('');
    expect(normalizePlate(' - . ')).toBe('');
  });
});

describe('валидни български номера', () => {
  it('has 30 regions', () => {
    expect(BG_REGION_CODES).toHaveLength(30);
  });

  it.each([...BG_REGION_CODES])('accepts region %s', (code) => {
    const plate = `${code}1234AB`;
    expect(isValidBgPlate(plate)).toBe(true);
    expect(parseBgPlate(plate)).toEqual({ region: code, digits: '1234', series: 'AB' });
    expect(checkPlate(plate)).toEqual({ ok: true, plate });
  });

  it('accepts a series with one letter', () => {
    expect(parseBgPlate('A1234K')).toEqual({ region: 'A', digits: '1234', series: 'K' });
  });

  it('recognizes CB as region CB, not C', () => {
    expect(parseBgPlate('CB1234AB')?.region).toBe('CB');
    expect(parseBgPlate('C1234AB')?.region).toBe('C');
    expect(parseBgPlate('CA1234BB')?.region).toBe('CA');
  });
});

describe('невалидни номера', () => {
  it.each(['CB123AB', 'ZZ1234AB', 'CB1234ABC', 'CB1234AD', '', 'CB12345AB', 'CB1234'])('rejects "%s"', (plate) => {
    expect(isValidBgPlate(plate)).toBe(false);
    expect(parseBgPlate(plate)).toBeNull();
    expect(checkPlate(plate).ok).toBe(false);
  });
});

describe('formatPlate', () => {
  it('splits a Bulgarian plate into three parts', () => {
    expect(formatPlate('CB1234AB')).toBe('CB 1234 AB');
    expect(formatPlate('A1234KH')).toBe('A 1234 KH');
  });

  it('leaves a foreign or unknown plate unchanged', () => {
    expect(formatPlate('DE12345')).toBe('DE12345');
    expect(formatPlate('ZZ1234AB')).toBe('ZZ1234AB');
  });
});

describe('checkPlate', () => {
  it('normalizes the input', () => {
    expect(checkPlate('св 1234 ав')).toEqual({ ok: true, plate: 'CB1234AB' });
  });

  it('is looser for a foreign plate', () => {
    expect(checkPlate('DE12345', true)).toEqual({ ok: true, plate: 'DE12345' });
    expect(checkPlate('de 123 45', true)).toEqual({ ok: true, plate: 'DE12345' });
    expect(checkPlate('DE12345').ok).toBe(false);
  });

  it('rejects garbage even for a foreign plate', () => {
    expect(checkPlate('!!', true).ok).toBe(false);
    expect(checkPlate('', true).ok).toBe(false);
    expect(checkPlate('A', true).ok).toBe(false);
  });
});

// Контрольорът приема и български, и чужди номера.
describe('checkAnyPlate', () => {
  it('accepts a Bulgarian plate written in Cyrillic', () => {
    expect(checkAnyPlate('св 1234 ав')).toEqual({ ok: true, plate: 'CB1234AB' });
  });

  it('accepts a foreign plate', () => {
    expect(checkAnyPlate('de 123 45')).toEqual({ ok: true, plate: 'DE12345' });
  });

  it('rejects garbage', () => {
    expect(checkAnyPlate('!!').ok).toBe(false);
    expect(checkAnyPlate('').ok).toBe(false);
  });
});
