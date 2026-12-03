import { describe, expect, it } from 'vitest';
import { translate } from '@/i18n';

// Единствено и множествено число в преводите („1 зона“, „3 зони“).
describe('translate with plural forms', () => {
  it('uses the singular for 1 and the plural otherwise in Bulgarian', () => {
    expect(translate('bg', 'zones.count', { n: 1 })).toBe('1 зона');
    expect(translate('bg', 'zones.count', { n: 3 })).toBe('3 зони');
    expect(translate('bg', 'zones.count', { n: 0 })).toBe('0 зони');
  });

  it('does the same in English', () => {
    expect(translate('en', 'zones.count', { n: 1 })).toBe('1 zone');
    expect(translate('en', 'zones.count', { n: 2 })).toBe('2 zones');
  });

  it('makes the verb agree with the number of minutes', () => {
    expect(translate('bg', 'session.remainingMinutes', { n: 1 })).toBe('Остава 1 мин');
    expect(translate('bg', 'session.remainingMinutes', { n: 5 })).toBe('Остават 5 мин');
  });

  it('falls back to the plural when no number is given', () => {
    expect(translate('bg', 'zones.count')).toBe('{n} зони');
  });

  it('leaves texts without forms unchanged', () => {
    expect(translate('bg', 'zones.title')).toBe('Зони и цени');
  });
});
