import os from 'node:os';
import type { NextConfig } from 'next';

// Next 16 блокира dev заявки от „чужди“ адреси. Телефонът отваря лаптопа по неговия LAN IP
// (Wi-Fi, хотспот на iPhone 172.20.10.x, Android 192.168.43.x) или през HTTPS тунел.
// Добавяме текущите IP-та на компютъра + обичайните частни мрежи (ако мрежата се смени, докато dev върви).
const ownLanIps = Object.values(os.networkInterfaces())
  .flat()
  .filter((a): a is os.NetworkInterfaceInfo => !!a && a.family === 'IPv4' && !a.internal)
  .map((a) => a.address);

const nextConfig: NextConfig = {
  allowedDevOrigins: [...ownLanIps, '192.168.*.*', '10.*.*.*', '172.*.*.*', '*.trycloudflare.com'],
};

export default nextConfig;
