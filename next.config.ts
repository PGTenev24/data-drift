import os from 'node:os';
import type { NextConfig } from 'next';

// Next 16 блокира dev заявки от „чужди“ адреси. Телефонът отваря лаптопа по неговия LAN IP
// (Wi-Fi, хотспот на iPhone 172.20.10.x, Android 192.168.43.x) или през HTTPS тунел.
// Добавяме текущите IP-та на компютъра + обичайните частни мрежи (ако мрежата се смени, докато dev върви).
const ownLanIps = Object.values(os.networkInterfaces())
  .flat()
  .filter((a): a is os.NetworkInterfaceInfo => !!a && a.family === 'IPv4' && !a.internal)
  .map((a) => a.address);

/**
 * Защитни заглавки за всеки отговор: без вграждане в чужди сайтове (clickjacking), без
 * „отгатване“ на типа файл, по-малко изтичане на адреса към външни сайтове и без достъп до
 * камера и микрофон. Без строг script-src: темата се слага с вграден скрипт преди рисуването,
 * а такава политика би искала nonce на всяка страница — рискова промяна точно преди демото.
 * Referrer-Policy: strict-origin-when-cross-origin изпраща към външни сайтове (напр. плочките на OpenFreeMap) само origin-а.
 */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
];

const nextConfig: NextConfig = {
  allowedDevOrigins: [...ownLanIps, '192.168.*.*', '10.*.*.*', '172.*.*.*', '*.trycloudflare.com'],
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
