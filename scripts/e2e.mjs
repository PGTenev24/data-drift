// `node scripts/e2e.mjs [аргументи на playwright]` — пуска e2e тестовете и първо проверява браузъра.
// По подразбиране тестовете ползват Google Chrome (PW_CHANNEL=chrome). Ако Chrome го няма:
//   npm run e2e:install   и после   PW_CHANNEL=chromium  (PowerShell: $env:PW_CHANNEL="chromium")

import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IS_WINDOWS, log, runBin } from './lib.mjs';

function chromeCandidates() {
  if (IS_WINDOWS) {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
    return roots.map((r) => path.join(r, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  }
  if (process.platform === 'darwin') return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  return [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/opt/google/chrome/chrome',
    path.join(os.homedir(), '.local', 'bin', 'google-chrome'),
  ];
}

const channel = process.env.PW_CHANNEL ?? 'chrome';
if (channel === 'chrome' && !chromeCandidates().some((p) => existsSync(p))) {
  log.warn('Не намирам Google Chrome. Или го инсталирай, или ползвай браузъра на Playwright:');
  log.info('1. npm run e2e:install');
  log.info(IS_WINDOWS ? '2. PowerShell: $env:PW_CHANNEL="chromium"; npm run e2e' : '2. PW_CHANNEL=chromium npm run e2e');
  log.info('   (CMD: set PW_CHANNEL=chromium && npm run e2e)');
}

process.exit(runBin('@playwright/test', 'playwright', ['test', ...process.argv.slice(2)]));
