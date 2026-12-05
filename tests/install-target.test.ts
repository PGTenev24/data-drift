import { describe, expect, it } from 'vitest';
import { cleanOrigin, isPublicHttpsOrigin, isTunnelUrl, pickQrTarget, recordRoot } from '../scripts/qr-lib.mjs';

const TUNNEL = 'https://calm-fox-123.trycloudflare.com';

describe('isPublicHttpsOrigin', () => {
  it('accepts public https hosts', () => {
    expect(isPublicHttpsOrigin(TUNNEL)).toBe(true);
    expect(isPublicHttpsOrigin('https://parkit.example')).toBe(true);
  });
  it('rejects http, localhost, LAN, .local, IPs and garbage', () => {
    for (const o of [
      'http://parkit.example',
      'https://localhost:3000',
      'https://192.168.1.5:3000',
      'https://[::1]:3000',
      'https://mypc.local',
      'https://intranet',
      'not a url',
      '',
    ]) {
      expect(isPublicHttpsOrigin(o), o).toBe(false);
    }
  });
});

describe('isTunnelUrl', () => {
  it('only https trycloudflare origins', () => {
    expect(isTunnelUrl(TUNNEL)).toBe(true);
    expect(isTunnelUrl('http://a.trycloudflare.com')).toBe(false);
    expect(isTunnelUrl('https://a.trycloudflare.com/path')).toBe(false);
    expect(isTunnelUrl('https://evil.example/.trycloudflare.com')).toBe(false);
    expect(isTunnelUrl(null)).toBe(false);
  });
});

describe('pickQrTarget', () => {
  const local = 'http://localhost:3000';
  it('1. a public https APP_URL wins: a spoofed Host header cannot change the QR', () => {
    const r = pickQrTarget({ requestOrigin: 'https://evil.example', recordedUrl: TUNNEL, appUrl: 'https://parkit.example' });
    expect(r).toEqual({ url: 'https://parkit.example', source: 'appUrl', needsHttps: false });
  });
  it('2. without APP_URL a public https request wins (opened through the tunnel)', () => {
    const r = pickQrTarget({ requestOrigin: TUNNEL, recordedUrl: 'https://other.trycloudflare.com', appUrl: null });
    expect(r).toEqual({ url: TUNNEL, source: 'request', needsHttps: false });
  });
  it('2b. a recorded tunnel beats a local request and a non-public APP_URL', () => {
    const r = pickQrTarget({ requestOrigin: local, recordedUrl: TUNNEL, appUrl: 'http://192.168.1.5:3000' });
    expect(r).toEqual({ url: TUNNEL, source: 'tunnel', needsHttps: false });
  });
  it('a Host with a path, user info or other junk is never put into the QR', () => {
    for (const bad of ['https://a.example/x', 'https://u@a.example', 'javascript:alert(1)', 'not a url']) {
      const r = pickQrTarget({ requestOrigin: bad });
      expect(r).toEqual({ url: 'http://localhost', source: 'local', needsHttps: true });
    }
  });
  it('cleanOrigin keeps only scheme://host[:port]', () => {
    expect(cleanOrigin('https://x.trycloudflare.com')).toBe('https://x.trycloudflare.com');
    expect(cleanOrigin('https://x.example/')).toBe('https://x.example');
    expect(cleanOrigin('http://localhost:3000')).toBe('http://localhost:3000');
    expect(cleanOrigin('https://x.example/path')).toBeNull();
    expect(cleanOrigin('ftp://x.example')).toBeNull();
  });
  it('recordRoot: PARKIT_RECORD_ROOT (e2e isolation) or the project folder', () => {
    expect(recordRoot({ PARKIT_RECORD_ROOT: 'C:\\tmp\\iso' }, 'C:\\proj')).toBe('C:\\tmp\\iso');
    expect(recordRoot({}, 'C:\\proj')).toBe('C:\\proj');
  });
  it('ignores a recorded url that is not a tunnel address', () => {
    const r = pickQrTarget({ requestOrigin: local, recordedUrl: 'javascript:alert(1)', appUrl: null });
    expect(r.source).toBe('local');
  });
  it('3. APP_URL when there is no tunnel', () => {
    const r = pickQrTarget({ requestOrigin: local, recordedUrl: null, appUrl: 'https://parkit.example' });
    expect(r).toEqual({ url: 'https://parkit.example', source: 'appUrl', needsHttps: false });
  });
  it('3b. a non-https APP_URL still asks for https', () => {
    expect(pickQrTarget({ requestOrigin: local, appUrl: 'http://192.168.1.5:3000' }).needsHttps).toBe(true);
  });
  it('4. otherwise the request origin with the https hint', () => {
    expect(pickQrTarget({ requestOrigin: local })).toEqual({ url: local, source: 'local', needsHttps: true });
  });
  it('a LAN https request is not public', () => {
    expect(pickQrTarget({ requestOrigin: 'https://192.168.1.5:3000', recordedUrl: TUNNEL }).source).toBe('tunnel');
  });
});
