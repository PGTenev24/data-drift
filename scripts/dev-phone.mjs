// `npm run dev:phone`  — dev сървър, достъпен от телефон в същата мрежа (http://<IP>:3000).
// `npm run dev:https`  — същото, но с HTTPS (самоподписан сертификат от Next → телефонът ще покаже предупреждение).
//
// По обикновен HTTP през LAN телефонът няма GPS, известия и инсталиране (браузърът ги иска само по HTTPS).
// Тогава ползвай бутона „Демо локация“ или `npm run tunnel` (истински HTTPS).
// Опции: --port 3001 (или PORT=3001 в .env).

import { IS_WINDOWS, bold, binPath, cyan, devPort, isPortOpen, lanAddresses, loadEnv, log, runForever } from './lib.mjs';

loadEnv();
const args = process.argv.slice(2);
const https = args.includes('--https');
const port = devPort(args);
const scheme = https ? 'https' : 'http';

const addresses = lanAddresses();
console.log(`\n${bold('ПаркирайБГ — dev сървър за телефон')}`);
console.log(`  На този компютър:  ${cyan(`${scheme}://localhost:${port}`)}`);
if (addresses.length === 0) {
  log.warn('Не намирам локална мрежа. Свържи лаптопа към Wi-Fi/хотспот или ползвай „npm run tunnel“.');
} else {
  for (const [i, a] of addresses.entries()) {
    const label = a.virtual
      ? `(${a.name} — виртуален адаптер ${a.kind}, телефонът не го вижда)`
      : a.hotspot
        ? `(${a.name} — хотспот)`
        : `(${a.name})`;
    const url = `${scheme}://${a.address}:${port}`;
    console.log(`  ${i === 0 && !a.virtual ? 'На телефона:      ' : '                   '}${a.virtual ? url : cyan(bold(url))} ${label}`);
  }
}
console.log('\n  Телефонът трябва да е в същата Wi-Fi мрежа (или на хотспота на лаптопа/телефона).');
if (!https) console.log('  По HTTP няма GPS на телефона → бутон „Демо локация“ или „npm run tunnel“.');
if (https) console.log('  Сертификатът е самоподписан: на телефона натисни „Разширени → Продължи“.');
if (IS_WINDOWS) {
  console.log(
    '  Windows: ако излезе прозорец на защитната стена — разреши „Частни мрежи“ за Node.js.\n' +
      '  Ако Wi-Fi мрежата е отбелязана като „Обществена“, телефонът няма да се свърже —\n' +
      '  смени я на „Частна“ (Настройки → Мрежа → Wi-Fi → свойства) или ползвай „npm run tunnel“.\n' +
      `  Ако прозорецът не е излязъл, в PowerShell като администратор:\n` +
      `    New-NetFirewallRule -DisplayName "ПаркирайБГ dev" -Direction Inbound -Protocol TCP -LocalPort ${port} -Action Allow -Profile Private`,
  );
}
console.log('');

// Next 16 позволява само един `next dev` на папка. Ако сървърът вече върви на този порт,
// не пускаме втори — само показваме адресите за телефона.
if (await isPortOpen(port)) {
  log.ok(`На порт ${port} вече върви сървър — ползвам него (не пускам втори).`);
  const real = addresses.filter((a) => !a.virtual);
  if (real.length && !(await isPortOpen(port, real[0].address))) {
    log.warn(
      `Сървърът не отговаря на ${real[0].address}:${port} — вероятно слуша само на localhost. ` +
        'Спри го и пусни „npm run dev:phone“, за да слуша на всички адреси.',
    );
  }
  if (https) log.warn('Върви вече пуснат сървър: ако е по HTTP, HTTPS адресът няма да работи — ползвай „npm run tunnel“.');
  process.exit(0);
}

const nextArgs = ['dev', '--hostname', '0.0.0.0', '--port', String(port)];
if (https) nextArgs.push('--experimental-https');
runForever(process.execPath, [binPath('next', 'next'), ...nextArgs]);
