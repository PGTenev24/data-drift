import { describe, expect, it } from 'vitest';
import { buildSmsBody, buildSmsHref, isIOS } from '@/lib/sms';

describe('buildSmsHref', () => {
  it('uses one format for iPhone and Android: sms:<number>?&body=<text>', () => {
    expect(buildSmsHref('1302', 'CB1234AB')).toBe('sms:1302?&body=CB1234AB');
  });

  it('removes spaces from the number', () => {
    expect(buildSmsHref(' 13 02 ', 'CB1234AB')).toBe('sms:1302?&body=CB1234AB');
    expect(buildSmsHref('+359 88 123 4567', 'X')).toBe('sms:+359881234567?&body=X');
  });

  it('encodes the text', () => {
    expect(buildSmsHref('1906', 'CB1234AB 60')).toBe('sms:1906?&body=CB1234AB%2060');
    expect(buildSmsHref('1906', 'Синя&зона')).toBe(`sms:1906?&body=${encodeURIComponent('Синя&зона')}`);
  });

  it('keeps the same format with an empty text', () => {
    expect(buildSmsHref('1906', '')).toBe('sms:1906?&body=');
  });
});

describe('buildSmsBody', () => {
  it('turns a Cyrillic plate into Latin without spaces', () => {
    expect(buildSmsBody('{plate}', 'СВ 1234 АВ')).toBe('CB1234AB');
    expect(buildSmsHref('1902', buildSmsBody('{plate}', 'св-1234-ав'))).toBe('sms:1902?&body=CB1234AB');
  });

  it('fills the template and falls back to just the plate', () => {
    expect(buildSmsBody('P {plate}', 'A1234KH')).toBe('P A1234KH');
    expect(buildSmsBody(null, 'A1234KH')).toBe('A1234KH');
    expect(buildSmsBody('', 'A1234KH')).toBe('A1234KH');
    expect(buildSmsBody('без шаблон', 'A1234KH')).toBe('A1234KH');
  });
});

describe('buildSmsBody: допълнителни случаи', () => {
  it('removes spaces and dashes from the plate', () => {
    expect(buildSmsBody('{plate}', 'CB 1234 AB')).toBe('CB1234AB');
    expect(buildSmsBody('X {plate}', 'cb-1234-ab')).toBe('X CB1234AB');
  });

  it('handles a Cyrillic plate and the empty text in the link', () => {
    expect(buildSmsHref('1901', buildSmsBody(null, 'А 1234 КН'))).toBe('sms:1901?&body=A1234KH');
    expect(buildSmsBody('{plate}', '')).toBe('');
    expect(buildSmsHref('1901', buildSmsBody('{plate}', ''))).toBe('sms:1901?&body=');
  });
});

describe('isIOS', () => {
  it('detects iPhone and iPadOS', () => {
    expect(isIOS('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(true);
    expect(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isIOS('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe(false);
  });
});
