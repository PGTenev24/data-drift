# ПаркирайБГ

Едно приложение за плащане на платено паркиране във всеки град в България: отваряш го, то намира зоната ти по GPS, показва цената и плащаш с един бутон.

Проектът работи еднакво на **Windows 10/11 x64** (лаптопът за демото) и **Linux x64** (разработка). Не трябват Docker, WSL или Git Bash — всички команди са `npm run …` и вървят в PowerShell, CMD и bash.

## Изисквания

| | Windows (демо) | Linux (разработка) |
|---|---|---|
| Node.js | **24 LTS или 26 LTS, x64** — „Windows Installer (.msi)“ от [nodejs.org](https://nodejs.org) | `sudo pacman -S nodejs npm` (Arch) или nvm |
| Git | [git-scm.com](https://git-scm.com) (настройките по подразбиране са ОК) | `sudo pacman -S git` |
| За HTTPS линк към телефона (по желание) | `winget install --id Cloudflare.cloudflared` | `sudo pacman -S cloudflared` |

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

**Ако PowerShell каже** `npm.ps1 cannot be loaded because running scripts is disabled` — пусни веднъж
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (или ползвай `npm.cmd` вместо `npm`, или CMD).

## Пускане на Linux

```bash
npm run setup
npm run dev        # http://localhost:3000
```

## Отваряне на телефона

| Начин | Команда | GPS / известия / инсталиране |
|---|---|---|
| Същата Wi-Fi мрежа (или хотспот) | `npm run dev:phone` → отпечатва `http://192.168.x.x:3000` | **Не** (браузърът ги дава само по HTTPS) → бутон „Демо локация“ |
| HTTPS тунел (най-сигурно за демото) | `npm run dev` в един прозорец, `npm run tunnel` в друг → `https://….trycloudflare.com` | **Да** |
| HTTPS в локалната мрежа | `npm run dev:https` | Да, след „Продължи“ при предупреждението за сертификата |

Windows: при първото пускане излиза прозорец на защитната стена — разреши **„Частни мрежи“**. Ако Wi-Fi мрежата е „Обществена“, телефонът няма да се свърже: смени я на „Частна“ или ползвай `npm run tunnel`. На хакатон Wi-Fi често блокира връзки между устройства — тогава тунелът или хотспот от телефона.

План Б без телефон: Chrome на лаптопа → DevTools → изглед на телефон 390 px.

## Команди

| Команда | Какво прави |
|---|---|
| `npm run setup` | Всичко от нулата: проверка, `.env`, пакети, база + демо данни |
| `npm run doctor` | Проверява Node версия, x64, папката (OneDrive, кирилица) |
| `npm run dev` / `dev:phone` / `dev:https` | Dev сървър: само за този компютър / за телефон / с HTTPS |
| `npm run tunnel` | Публичен HTTPS линк към сървъра (cloudflared) |
| `npm run build` → `npm start` | Продукционен билд (по-бърз за демото) |
| `npm run db:reset` | Изтрива локалната база и я създава наново с демо данните |
| `npm run db:generate` / `db:push` / `db:seed` | Отделните стъпки за базата |
| `npm run typecheck` / `lint` / `test` / `e2e` | Проверки и тестове (`e2e:install` веднъж за браузъра) |
| `npm run clean` / `clean:all` | Трие кеша (и `node_modules` с `:all`), после `npm run setup` |

## Настройки (`.env`)

Виж [`.env.example`](.env.example) — всяка променлива е обяснена. Локално базата е SQLite файл (`prisma/dev.db`); онлайн (Vercel) — PostgreSQL: сложи `DATABASE_URL=postgresql://…` и скриптовете сами сменят схемата.

## Чести проблеми

| Проблем | Решение |
|---|---|
| `EBUSY` / `EPERM` при инсталиране или `db:reset` (Windows) | Спри `npm run dev`, затвори други терминали в папката, изчакай антивируса; после `npm run clean:all` и `npm run setup` |
| Телефонът не отваря `http://192.168…` | Защитна стена / „Обществена“ мрежа / Wi-Fi с изолация → `npm run tunnel` |
| Кирилицата е „????“ в `.env` или JSON | Файлът е записан като ANSI. Отвори го във VS Code → „Save with Encoding“ → UTF-8 |
| `Port 3000 is in use` | `npm run dev -- --port 3001` (за `dev:phone`/`tunnel`: `--port 3001`) |
