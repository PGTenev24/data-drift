# ПаркирайБГ

ПаркирайБГ е приложение за плащане на платено паркиране в България. Основният град е **Бургас** с 14 истински платени зони (Синя зона – Подзони 1–9, Зелена зона – Подзони 1–5, цена 1,00 €/ч, официален източник в `/sources`); София, Пловдив и Варна са ДЕМО данни. Отваряш го на телефона, то намира зоната ти по GPS, показва цената и плащаш с един бутон (с карта или с SMS). Таймерът показва колко време остава и напомня преди края.

Основни функции:

- карта с платените зони, цени, работно време и безплатни периоди (вечер, неделя, официални празници);
- плащане в 3 докосвания, удължаване на паркирането, плащане с карта или SMS (там, където зоната е само SMS);
- коли на профила (напр. „Семейна“, „Служебна“), история на паркиранията и разписки за печат (`/history`, `/receipt/:id`);
- настройки (`/settings`): език български/английски, тема, „Голям текст“, напомняния, инсталиране като приложение;
- инсталиране като приложение на телефона (PWA) с офлайн страница;
- админ панел на общината (`/admin`): табло с приходи и активни паркирания, редактор на зони с чертане на границата върху картата (`/admin/zones`);
- проверка на номер за контрольор (`/inspector`).

Проектът работи еднакво на **Windows 10/11 x64** (лаптопът за демото) и **Linux x64** (разработка). Не трябват Docker, WSL или Git Bash — всички команди са `npm run …` и вървят в PowerShell, CMD и bash.

## Изисквания

| | Windows (демо) | Linux (разработка) |
|---|---|---|
| Node.js | **24 LTS или 26 LTS, x64** — „Windows Installer (.msi)“ от [nodejs.org](https://nodejs.org) (най-малко 22.12) | `sudo pacman -S nodejs npm` (Arch) или nvm |
| Git | [git-scm.com](https://git-scm.com) (настройките по подразбиране са ОК) | `sudo pacman -S git` |
| HTTPS линк към телефона (по желание) | `winget install --id Cloudflare.cloudflared` | `sudo pacman -S cloudflared` (macOS: `brew install cloudflared`) |
| Google Chrome (само за `npm run e2e`) | [google.com/chrome](https://www.google.com/chrome) | `google-chrome` от AUR или от Google |

Не се поддържат: 32-битов Node и Windows на ARM (базата libSQL няма готов файл за тях). `npm run doctor` проверява всичко това.

## Пускане на Windows (стъпка по стъпка)

1. Инсталирай Node.js (x64 LTS) и Git. Затвори и отвори терминала наново.
2. Отвори **PowerShell** (или Windows Terminal) и сложи проекта в кратка папка без кирилица и **извън OneDrive** (OneDrive заключва файлове и чупи билда):
   ```powershell
   mkdir C:\dev; cd C:\dev
   git clone https://github.com/PGTenev24/data-drift.git parkiraibg
   cd parkiraibg
   ```
3. Инсталирай и настрой всичко с една команда:
   ```powershell
   npm run setup
   ```
   Тя проверява компютъра, прави `.env` (със случаен ключ), инсталира пакетите и създава базата с демо данните.
4. Пусни приложението:
   ```powershell
   npm run dev
   ```
   и отвори http://localhost:3000.
5. Спиране: `Ctrl+C` в същия прозорец.

Ако PowerShell каже `npm.ps1 cannot be loaded because running scripts is disabled`, пусни веднъж `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (или ползвай `npm.cmd` вместо `npm`, или CMD).

## Пускане на Linux

```bash
npm run setup
npm run dev        # http://localhost:3000
```

## Пускане като приложение (едно натискане)

Без терминал и без отделен браузър: `npm run launch` пуска сървъра на заден план (ако вече не върви) и отваря ПаркирайБГ в **самостоятелен прозорец** без адресна лента и табове (Google Chrome, Chromium или Microsoft Edge с `--app`). Не трябват sudo или администратор.

```bash
npm run launch     # сървър + прозорец; втори път не дублира нищо (само показва прозореца)
npm run stop       # спира сървъра, пуснат от launch (прозорецът остава — затвори го като всеки друг)
```

- Сървърът е отделен процес — оцелява, ако затвориш терминала или прозореца. Логът е в `.next/launch.log`, PID-ът в `.next/launch.pid`; `npm run stop` спира само този процес (и подпроцесите му), не друг `npm run dev` или Chrome.
- Ако сървърът не тръгне до 60 секунди, излиза грешка с последните редове от лога (при пускане от иконата/клавиша — като известие).
- Браузърът е с отделен профил (Linux: `~/.cache/parkiraibg-profile`, Windows: `%LOCALAPPDATA%\parkiraibg-profile`), затова не пречи на обикновения ти Chrome. Флагове: `--ignore-gpu-blocklist --enable-gpu-rasterization --use-gl=angle` (по-гладка карта).
- Опции: `npm run launch -- --port 3001`, `npm run launch -- --no-browser` (само сървъра).

**Linux — икона в лаунчера.** Файлът `~/.local/share/applications/ParkirayBG.desktop` показва „ПаркирайБГ“ в лаунчера (wofi и т.н.) с иконата от `public/icons/`. Ако проектът е на друго място, смени пътищата в `Exec=`, `Path=` и `Icon=`:

```ini
[Desktop Entry]
Type=Application
Name=ПаркирайБГ
Exec=node /home/<потребител>/projects/parkiraibg/scripts/launch.mjs
Path=/home/<потребител>/projects/parkiraibg
Icon=/home/<потребител>/projects/parkiraibg/public/icons/icon-512.png
Terminal=false
Categories=Utility;Maps;
StartupWMClass=chrome-localhost__-Default
```

**Hyprland — клавиш `Super+Shift+Q`.** `Super+Q` вече пуска терминала, затова клавишът е `Super+Shift+Q`. В `~/.config/hypr/hyprland.lua` (Lua конфиг, Hyprland 0.55+):

```lua
hl.bind(mainMod .. " + SHIFT + Q", hl.dsp.exec_cmd("node ~/projects/parkiraibg/scripts/launch.mjs"))
hl.window_rule({
    name  = "parkiraibg-app",
    match = { class = "^(chrome-localhost__-Default)$" },
    float = true, size = "1400 900", center = true,
})
```

Със стария `hyprland.conf`: `bind = SUPER SHIFT, Q, exec, node ~/projects/parkiraibg/scripts/launch.mjs`. След промяна — `hyprctl reload`.

**Windows — двоен клик.** `launch.cmd` в папката на проекта (двоен клик). `launch.ps1` прави същото от PowerShell (`.\launch.ps1`) или с десен бутон → „Run with PowerShell“ (двоен клик по `.ps1` по подразбиране го отваря в Notepad). Търси `chrome.exe`, после `msedge.exe`. За пряк път на работния плот: десен бутон върху `launch.cmd` → „Send to → Desktop (create shortcut)“; иконата може да се смени с `public\favicon.ico`. Спиране: `npm run stop` в PowerShell или CMD.

## Телефон

Телефонът и компютърът трябва да са в **една Wi-Fi мрежа** (или телефонът да е на хотспота на лаптопа, или лаптопът на хотспота на телефона).

| Начин | Команда | GPS / известия / инсталиране |
|---|---|---|
| Същата Wi-Fi мрежа | `npm run dev:phone` → отпечатва `http://192.168.x.x:3000` | **Не** (браузърът ги дава само по HTTPS) → бутон „Демо локация“ |
| HTTPS в локалната мрежа | `npm run dev:https` (същото като `npm run dev:phone -- --https`) | Да, след „Разширени → Продължи“ при предупреждението за сертификата |
| HTTPS тунел (най-сигурно за демото) | `npm run dev` в един прозорец, `npm run tunnel` в друг → `https://….trycloudflare.com` | **Да** |

Подробности:

- `npm run dev:phone` отпечатва адресите на лаптопа: първо Wi-Fi и хотспот, а виртуалните адаптери (WSL, Hyper-V, VirtualBox, VMware, Docker, Tailscale, VPN) са отбелязани накрая — телефонът не ги вижда. Отвори адреса на телефона в браузъра.
- Ако `npm run dev` вече върви на същия порт, `dev:phone` **не пуска втори сървър** (Next позволява един `next dev` на папка) — само показва адресите. Това важи само ако сървърът слуша на всички адреси; иначе спри го и пусни `npm run dev:phone`.
- `npm run tunnel` изисква `cloudflared` (`winget install --id Cloudflare.cloudflared` на Windows, `brew install cloudflared` на macOS, `sudo pacman -S cloudflared` на Arch) и вече пуснат сървър на порта. Линкът е различен при всяко пускане и важи, докато прозорецът е отворен.
- Друг порт: `npm run dev:phone -- --port 3001` и `npm run tunnel -- --port 3001`.
- **Какво работи по обикновен HTTP:** карта, зони, цени, плащане, таймер, история. **Не работят** GPS, известия и „Инсталирай“ — ползвай „Демо локация“ (Синя зона – Подзона 5 в Бургас).
- **Инсталиране като приложение (PWA):** отвори HTTPS линка (тунела) и натисни „Инсталирай“ (Android/Chrome) или „Сподели“ → „Добави към началния екран“ (iPhone/Safari).
- **Защитна стена на Windows:** при първото пускане излиза прозорец — разреши **„Частни мрежи“** за Node.js. Ако Wi-Fi мрежата е „Обществена“, телефонът няма да се свърже: смени я на „Частна“ (Настройки → Мрежа и интернет → Wi-Fi → свойства) или ползвай тунела. Ако прозорецът не е излязъл, в PowerShell като администратор:
  ```powershell
  New-NetFirewallRule -DisplayName "ПаркирайБГ dev" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
  ```
- **Хотспот:** на хакатон Wi-Fi често блокира връзки между устройства. Включи хотспот на телефона, свържи лаптопа към него и пусни `npm run dev:phone` — или просто ползвай тунела, който не зависи от мрежата.

## Демо акаунти

Парола за всички: `demo1234`. Страницата за вход има бутони с едно докосване за трите акаунта („Шофьор“, „Администратор (демо)“, „Контрольор“).

| Акаунт | Роля | Какво има |
|---|---|---|
| `user@demo.bg` | Шофьор | коли `CB 1234 AB` („Семейна“) и `A 1234 KH` („Служебна“) |
| `admin@demo.bg` | Администратор на общината | табло и зони |
| `inspector@demo.bg` | Контрольор | проверка на номер |

В демо данните има две активни паркирания за контрольора: `CA 7777 BB` (платено с карта) и `CO 2468 KX` (платено с SMS, непроверено). Зелена зона Варна е само SMS (номер 1906). „Демо локация“ е точка в Бургас (Синя зона – Подзона 5). Плащането е mock и винаги минава (`DEMO_MODE=true`).

## Демо пред журито (2–3 минути, от Бургас)

Подготовка: `npm run db:reset` (свежи данни), `npm run build`, после `npm start` в един прозорец и `npm run tunnel` в друг (или просто `npm run dev`). Отвори линка на телефона. За да са зоните платени по всяко време (вечер, неделя, празник), сложи `DEMO_IGNORE_SCHEDULE=true` в `.env` и рестартирай.

1. **Карта на Бургас.** Отвори приложението: картата е центрирана върху Бургас и показва **14-те истински платени зони** — Синя зона Подзони 1–9 и Зелена зона Подзони 1–5, с надписи. Кажи: цени и часове са по официалните източници.
2. **Демо локация.** Натисни „Демо локация“ → открива се **Синя зона – Подзона 5**, **1,00 €/ч**, с бележка **„Сверено“** (сверено с официален източник).
3. **Плащане.** „Паркирай тук“ → избери колата → избери **1 ч** → **„Плати 1,00 €“**. Плащането е „ДЕМО плащане — не се теглят пари“. (Влез първо с „Шофьор“ от страницата за вход, ако се иска вход.)
4. **Таймер и удължаване.** Показва се големият таймер „Остават …“. Натисни **„Удължи с 1 ч“** — „Платено до …“ се обновява веднага. (По желание „Включи известията“ — само по HTTPS.)
5. **Източници.** Отвори `/sources`: официален източник и дата на сверяване за зоните на Бургас; ДЕМО градовете са ясно отбелязани.
6. **По желание:**
   - **Без WebGL2:** отвори `/?nowebgl=1` — статична карта (ArcGIS Export Map) с придвижване и мащаб плюс списък със зоните.
   - **Админ:** влез като „Администратор (демо)“ → „Табло“ (паркирани сега, приходи) и „Зони“ → „Редактирай“ (цена, начертай наново границата).
   - **Контрольор:** влез като „Контрольор“ → „Проверка“: `CA 7777 BB` → „ПЛАТЕНО до …“; `CO 2468 KX` → „Платено с SMS до …“; `CB 9999 XX` → „НЯМА ПЛАЩАНЕ“.
   - **SMS зона:** покажи, че Бургас е с истинския номер **1356** (синя зона; 1357 за зелена) и предупреждението „Това е истинският кратък номер на Община …“. **Не изпращай SMS.**
   - **Език и голям текст:** „Настройки“ → „Език“: English, „Голям текст“.

**План Б**

- Без телефон: Chrome на лаптопа → DevTools (`F12`) → изглед на телефон 390 px.
- Без интернет: зоните се виждат и без плочките на картата („Картата не се зарежда — зоните са показани.“), плащането е mock, а инсталираното приложение показва офлайн страница.
- Компютър без WebGL2: приложението само минава на статичната карта със списък със зони (виж „Карта“).

## Какво следва

- интеграция с общините и истинските системи за контрол;
- разпознаване на номера с камера;
- абонаменти и карти за живущи;
- фактури за фирми;
- Web Push известия при заключен телефон (сега напомнянето работи, докато приложението е отворено);
- още градове.

## Тестове

- **Unit:** `npm test` (Vitest, папка `tests/`).
- **e2e:** `npm run e2e` (Playwright, папка `e2e/`, Google Chrome; без Chrome — `npm run e2e:install` и `PW_CHANNEL=chromium`: PowerShell `$env:PW_CHANNEL="chromium"; npm run e2e`, CMD `set PW_CHANNEL=chromium && npm run e2e`). Покриват и пътя без WebGL (`?nowebgl=1`).
- **Всичко наведнъж:** `npm run check` (typecheck, lint, unit, build; `-- --no-build` пропуска build). Същото върви в GitHub Actions на Linux и Windows.

## Команди

| Команда | Какво прави |
|---|---|
| `npm run setup` | Всичко от нулата: проверка, `.env`, пакети, база + демо данни |
| `npm run doctor` | Проверява Node версия, x64, папката (OneDrive, кирилица) |
| `npm run dev` | Dev сървър за този компютър (http://localhost:3000) |
| `npm run launch` / `stop` | Пуска сървъра на заден план и отваря самостоятелен прозорец / спира този сървър |
| `npm run dev:phone` / `dev:https` | Dev сървър за телефон в същата мрежа / с HTTPS |
| `npm run tunnel` | Публичен HTTPS линк към сървъра (cloudflared) |
| `npm run build` → `npm start` | Продукционен билд (по-бърз за демото) |
| `npm run check` | Всички проверки: typecheck, lint, тестове и build |
| `npm run typecheck` / `lint` / `test` | Отделните проверки |
| `npm test` | Unit тестове (Vitest) |
| `npm run e2e` | Тестове в браузър (Playwright, по подразбиране Google Chrome), включително проверка без WebGL |
| `npm run e2e:install` | Сваля браузъра на Playwright; после `PW_CHANNEL=chromium` (PowerShell: `$env:PW_CHANNEL="chromium"`) |
| `npm run db:reset` | Изтрива локалната база и я създава наново с демо данните |
| `npm run db:generate` / `db:push` / `db:seed` | Отделните стъпки за базата |
| `npm run clean` / `clean:all` | Трие кеша (и `node_modules` с `:all`), после `npm run setup` |

## Настройки (`.env`)

Виж [`.env.example`](.env.example) — всяка променлива е обяснена.

| Променлива | Значение |
|---|---|
| `DATABASE_URL` | Локално SQLite файл (`file:./prisma/dev.db`); онлайн PostgreSQL (`postgresql://…`) — скриптовете сами сменят схемата |
| `AUTH_SECRET` | Ключ за сесиите; `npm run setup` го попълва сам |
| `AUTH_TRUST_HOST` | `true` — нужно за вход през IP на телефона и през тунела |
| `DEMO_MODE` | `true` — mock плащане, винаги успешно |
| `DEMO_IGNORE_SCHEDULE` | `true` — зоните са платени по всяко време |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Плащане през Stripe в тестов режим (по желание) |
| `ARCGIS_API_KEY` | ArcGIS API ключ за подложката на Esri (виж „Карта и атрибуция“); празен → публични плочки само за демо |
| `CONTACT_EMAIL` | Имейл за контакт, показван на страницата „Правна информация“ — задай го преди публично пускане |
| `PORT` | Порт за `dev:phone` и `tunnel` (3000 по подразбиране; за `next dev` ползвай `npm run dev -- --port N`) |

### Карта и атрибуция (Esri)

- **Без WebGL2** (стар компютър, виртуална машина, изключен хардуерен ускорител) интерактивната карта не може да тръгне. Тогава приложението автоматично показва **статична карта (ArcGIS Export Map)** с придвижване и мащаб, плюс списък със зоните — всичко (избор на зона, „Паркирай тук“, плащане) работи. За проверка го форсирай с `?nowebgl=1` (напр. `http://localhost:3000/?nowebgl=1`; важи за текущия раздел).
- `ARCGIS_API_KEY` е **по желание**: без него се ползват публични плочки на Esri само за демо; с него — официалният Basemap Styles service.
- Картите (основната и редакторът на зони в админ панела) са направени с **ArcGIS Maps SDK for JavaScript** (`@arcgis/core`): `MapView`, зоните са `Graphic` полигони, чертането на зони е със `SketchViewModel`. Настройката на подложката е на едно място: `src/lib/basemap.ts`.
- Без `ARCGIS_API_KEY` приложението ползва публичния слой **World Street Map** на Esri — **само за разработка и демо** (Esri го води „mature support“).
- С `ARCGIS_API_KEY` се ползва официалният **Basemap Styles service** (стил `arcgis/streets`, надписи на български или английски според езика). За реално публично пускане условията на Esri изискват безплатен [ArcGIS Developer](https://developers.arcgis.com/) акаунт и API ключ. Сложи го в `.env` като `ARCGIS_API_KEY=…` (във Vercel — като променлива на средата). Ключът се чете само на сървъра, не е `NEXT_PUBLIC_*` и не е в кода.
- Ключът неизбежно стига до браузъра (така работят ArcGIS ключовете), затова в ArcGIS ограничи ключа по **referrer** (само твоя домейн) и само до услугата за базови карти.
- SDK-то е голямо и се зарежда **само на страниците с карта** (`next/dynamic`, без сървърно рендиране). Служебните му файлове (workers, преводи) идват от CDN-а на Esri (`js.arcgis.com`).
- Service worker-ът не пази нищо от Esri в офлайн кеша — браузърът го кешира по правилата на Esri.
- Атрибуцията („Powered by Esri“ и източниците) се показва от SDK-то долу на картата, а „© OpenStreetMap contributors“ — долу вдясно, с връзка. Не ги скривай.
- Преди публично пускане задай и `CONTACT_EMAIL`.

## Онлайн версия (Vercel + PostgreSQL)

1. Направи безплатна PostgreSQL база в Neon или Supabase и вземи **pooled** адреса на връзката.
2. Във Vercel импортирай хранилището и задай променливите:
   - `DATABASE_URL` — pooled адресът (`postgresql://…?sslmode=require`);
   - `AUTH_SECRET` — дълъг случаен низ (напр. `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`);
   - `AUTH_TRUST_HOST=true`;
   - `DEMO_MODE=true`.
3. Билдът ползва автоматично скрипта `vercel-build` (подготвя схемата за PostgreSQL и пуска `next build`).
4. Еднократно, от лаптопа, със същия `DATABASE_URL` в `.env` (или зададен в терминала):
   ```
   npm run db:push
   npm run db:seed
   ```
5. Върни `.env` към `file:./prisma/dev.db` за локална работа.

### Stripe в тестов режим

1. Задай `STRIPE_SECRET_KEY=sk_test_…` и `DEMO_MODE=false`.
2. По желание: във Stripe добави webhook към `https://<адрес>/api/payments/stripe/webhook` и сложи подписа му в `STRIPE_WEBHOOK_SECRET` (`whsec_…`).
3. Тестова карта: `4242 4242 4242 4242`, произволна бъдеща дата и CVC.

## Данни и честност

- Демо зоните, цените и SMS номерата са **примерни** и не са официалните на общините.
- Празниците са по Кодекса на труда.
- Картата е ArcGIS Maps SDK for JavaScript с подложка „World Street Map“ на Esri (данни на Esri и © сътрудниците на OpenStreetMap). Атрибуцията („Powered by Esri“, източниците и © OpenStreetMap contributors) е винаги видима долу на картата — не я скривай.
- Страницата `/legal` („Правна информация“) и `/sources` („Източници на данни“) описват условията и откъде са данните.
- В демо режим никакви пари не се теглят.

## Чести проблеми

| Проблем | Решение |
|---|---|
| `EBUSY` / `EPERM` при инсталиране или `db:reset` (Windows) | Спри `npm run dev`, затвори други терминали в папката, изчакай антивируса; после `npm run clean:all` и `npm run setup` |
| Телефонът не отваря `http://192.168…` | Защитна стена / „Обществена“ мрежа / Wi-Fi с изолация → хотспот или `npm run tunnel` |
| Няма GPS, известия или „Инсталирай“ на телефона | Нужен е HTTPS → `npm run tunnel`; иначе бутон „Демо локация“ |
| `Не намирам cloudflared` | `winget install --id Cloudflare.cloudflared`, затвори и отвори терминала |
| `npm run e2e` не намира Chrome | `npm run e2e:install`, после `PW_CHANNEL=chromium` |
| Кирилицата е „????“ във файл (`.env`, JSON) | Файлът е записан като ANSI. Отвори го във VS Code → „Save with Encoding“ → UTF-8 |
| `Port 3000 is in use` / вече върви друг `next dev` | Или ползвай вече пуснатия сървър (`dev:phone` и `tunnel` го засичат), или го спри. Windows: `netstat -ano \| findstr :3000`, после `taskkill /PID <номер> /F`. Linux: `lsof -i :3000` или `fuser -k 3000/tcp`. Друг порт: `npm run dev -- --port 3001` |
| Картата е статична, без въртене/наклон | Липсва WebGL2 (виж „Карта“) — очаквано поведение; провери в `chrome://gpu` |
| Кирилицата е „????“ в конзолата на Windows | Ползвай Windows Terminal или пусни `chcp 65001` (скриптовете го правят сами); в PowerShell 5.1 виж и `[Console]::OutputEncoding = [Text.Encoding]::UTF8` |
| Зоните са безплатни, а искаш да демонстрираш плащане | `DEMO_IGNORE_SCHEDULE=true` в `.env` и рестарт |

## Структура на проекта

```
src/
  app/          екрани и API (карта, паркиране, история, настройки, admin, inspector)
  i18n/         текстове на български и английски
prisma/         схема, seed и демо данни (SQLite локално, PostgreSQL онлайн)
scripts/        команди за setup, база, dev:phone, launch/stop, tunnel, check, e2e, clean
e2e/            тестове в браузър (Playwright)
tests/          unit тестове (Vitest)
public/         иконки и файлове на приложението (PWA)
.github/        автоматични проверки (Linux и Windows)
```
