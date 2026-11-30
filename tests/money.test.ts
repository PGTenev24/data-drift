import { describe, expect, it } from 'vitest';
import { formatMoney } from '@/lib/money';

// Intl слага неразделим интервал ( ) — заменя се с обикновен.
const plain = (s: string) => s.replace(/[  ]/g, ' ');

describe('formatMoney', () => {
  it('formats bulgarian: 2,00 €', () => {
    expect(plain(formatMoney(200, 'bg'))).toBe('2,00 €');
    expect(plain(formatMoney(45, 'bg'))).toBe('0,45 €');
    expect(plain(formatMoney(0, 'bg'))).toBe('0,00 €');
    expect(plain(formatMoney(12345, 'bg'))).toBe('123,45 €');
  });

  it('formats english: €2.00', () => {
    expect(plain(formatMoney(200, 'en'))).toBe('€2.00');
    expect(plain(formatMoney(45, 'en'))).toBe('€0.45');
  });

  it('uses bg by default', () => {
    expect(plain(formatMoney(150))).toBe('1,50 €');
  });
});
