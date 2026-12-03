#!/usr/bin/env node
// Справка за платените зони в Бургас от prisma/data/burgas-zones.json (без зависимости).
// Ползване: node scripts/zones-report.mjs [--streets] [--zone "Синя 3"] [--json] [--help]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'prisma', 'data', 'burgas-zones.json');
const CACHE = join(ROOT, 'scripts', 'burgas-zones', 'osm-cache.json');

const HELP = `Справка за платените зони в Бургас (prisma/data/burgas-zones.json)

  node scripts/zones-report.mjs                 таблица за 14-те зони
  node scripts/zones-report.mjs --streets       + граничните и (по извод) вътрешните улици
  node scripts/zones-report.mjs --zone "Синя 3" само една зона (кратко име, ключ или номер като "blue-3")
  node scripts/zones-report.mjs --json          машинночетим изход
  node scripts/zones-report.mjs --help          тази помощ

Колони: Статус; Гран. = гранични улици/обекти (официален текст); Вътр. = вътрешни улици по извод от OSM
(нужен е scripts/burgas-zones/osm-cache.json, иначе "?"); Дупки = метри праволинейни връзки през дупки в OSM;
Липсва = неразрешени елементи (правят зоната DEMO).`;

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(HELP);
  process.exit(0);
}
const flags = new Set(args.filter((a) => a.startsWith('--')));
const zi = args.indexOf('--zone');
const zoneArg = zi >= 0 ? args[zi + 1] : null;
if (zi >= 0 && (!zoneArg || zoneArg.startsWith('--'))) {
  console.error('Грешка: --zone иска стойност, напр. --zone "Синя 3".');
  process.exit(1);
}

if (!existsSync(DATA)) {
  console.error(`Грешка: липсва ${DATA}.\nГенерирайте го с: node scripts/burgas-zones/build.mjs`);
  process.exit(1);
}
let zones;
try {
  zones = JSON.parse(readFileSync(DATA, 'utf8')).zones;
  if (!Array.isArray(zones)) throw new Error('няма масив "zones"');
} catch (e) {
  console.error(`Грешка: ${DATA} не може да се прочете (${e.message}).\nПуснете отново: node scripts/burgas-zones/build.mjs`);
  process.exit(1);
}

// ---- помощни
const cp = (s) => [...String(s)];
const padEnd = (s, n) => String(s) + ' '.repeat(Math.max(0, n - cp(s).length));
const padStart = (s, n) => ' '.repeat(Math.max(0, n - cp(s).length)) + String(s);

const stripName = (n) => n.replace(/^(бул\.|ул\.|пл\.)\s*/u, '').replace(/[„“"]/gu, '').trim().toLowerCase();
// имената в официалния текст, различаващи се от OSM
const ALIASES = { 'левски': 'васил левски', 'мария луиза': 'княгиня мария луиза', 'к. фотинов': 'константин фотинов' };
const canon = (n) => { const s = stripName(n); return ALIASES[s] ?? s; };

// ---- геометрия (локални метри около Бургас)
const KY = 111_320, KX = KY * Math.cos((42.5 * Math.PI) / 180);
const toXY = (lat, lon) => [(lon - 27.46) * KX, (lat - 42.5) * KY];
function pointInRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distToRing(p, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[i + 1];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy));
  }
  return best;
}
/** Точки през ~5 м по линията. */
function samplePoints(pts, step = 5) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k < n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}
const INNER_MIN_DEPTH_M = 15;
const INNER_MIN_SHARE = 0.5;

/**
 * Вътрешни улици по извод: именувани OSM пътища на зоната, които не са сред граничните ѝ и поне 50 % от дължината им
 * е вътре в контура `ring` на повече от 15 м от него. Останалите (по/до контура) са гранични на съседна зона.
 * null без кеш.
 */
function loadInner() {
  if (!existsSync(CACHE)) return null;
  try {
    const c = JSON.parse(readFileSync(CACHE, 'utf8'));
    const byId = new Map();
    for (const w of [...(c.highways ?? []), ...(c.streets ?? []), ...(c.extra ?? []), ...(c.areas ?? [])]) byId.set(w.id, w);
    return (z) => {
      const border = new Set(z.streets.map((s) => canon(s.name)));
      const ring = (z.ring ?? []).map(([lng, lat]) => toXY(lat, lng));
      const stat = new Map(); // име -> { n, deep }
      let unnamed = 0;
      for (const id of z.osmWayIds ?? []) {
        const w = byId.get(id);
        if (!w?.geometry || !w.tags?.highway) continue;
        if (!w.tags.name) { if (!['pedestrian', 'footway'].includes(w.tags.highway)) unnamed++; continue; }
        const name = w.tags.name.replace(/^бул\.\s*/u, '');
        if (border.has(canon(name))) continue;
        const st = stat.get(name) ?? { n: 0, deep: 0 };
        for (const p of samplePoints(w.geometry.map((q) => toXY(q.lat, q.lon)))) {
          st.n++;
          if (pointInRing(p, ring) && distToRing(p, ring) > INNER_MIN_DEPTH_M) st.deep++;
        }
        stat.set(name, st);
      }
      // контролната точка „вътрешна улица“ от генератора (поне 5 м навътре) е доказателство, че улицата е вътрешна
      const si = z.sampleInterior;
      const proven = si && si.depthM >= 5 ? si.street.replace(/^бул\.\s*/u, '') : null;
      const names = [], onContour = [];
      for (const [name, st] of stat) (name === proven || (st.n && st.deep / st.n >= INNER_MIN_SHARE) ? names : onContour).push(name);
      const sort = (a) => a.sort((x, y) => x.localeCompare(y, 'bg'));
      return { names: sort(names), onContour: sort(onContour), unnamed };
    };
  } catch {
    return null;
  }
}
const innerOf = loadInner();

const fmtStreet = (s) => s.name + (s.section ? ` (${s.section})` : '');
const rows = zones.map((z) => {
  const inner = innerOf ? innerOf(z) : null;
  return {
    key: z.key,
    shortName: z.shortName,
    status: z.dataStatus,
    statusReason: z.dataStatus === 'OFFICIAL' ? '' : z.statusReason,
    borderingCount: z.streets.length,
    innerCount: inner ? inner.names.length : null,
    osmGapM: z.stats?.bridgeM ?? 0,
    pedestrianExcludedM: z.stats?.pedestrianExcludedM ?? 0,
    missing: z.streets.filter((s) => s.kind !== 'street').map((s) => s.name),
    unresolved: z.rules?.missing ?? [],
    streets: z.streets.map(fmtStreet),
    innerStreets: inner ? inner.names : null,
    innerUnnamed: inner ? inner.unnamed : null,
    contourStreets: inner ? inner.onContour : null,
    bridges: z.stats?.bridges ?? [],
  };
});

let sel = rows;
if (zoneArg) {
  const q = zoneArg.trim().toLowerCase();
  sel = rows.filter((r) => r.shortName.toLowerCase() === q || r.key.toLowerCase() === q || r.key.toLowerCase().endsWith(q.replace(/\s+/g, '-')));
  if (!sel.length) {
    console.error(`Грешка: няма зона "${zoneArg}". Налични: ${rows.map((r) => r.shortName).join(', ')}.`);
    process.exit(1);
  }
}

if (flags.has('--json')) {
  console.log(JSON.stringify(sel, null, 2));
  process.exit(0);
}

// ---- таблица
const cols = [
  ['Зона', (r) => r.shortName, padEnd],
  ['Статус', (r) => r.status, padEnd],
  ['Гран.', (r) => r.borderingCount, padStart],
  ['Вътр.', (r) => (r.innerCount ?? '?'), padStart],
  ['Дупки,м', (r) => r.osmGapM, padStart],
  ['Липсва', (r) => (r.missing.length ? r.missing.join('; ') : '-'), padEnd],
];
const widths = cols.map(([h, f]) => Math.max(cp(h).length, ...sel.map((r) => cp(f(r)).length)));
const line = (cells) => cells.map((c, i) => cols[i][2](c, widths[i])).join('  ').trimEnd();
console.log(line(cols.map(([h]) => h)));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
for (const r of sel) console.log(line(cols.map(([, f]) => f(r))));
const off = sel.filter((r) => r.status === 'OFFICIAL').length;
console.log(`\nОбщо: ${sel.length} зони, OFFICIAL ${off}, DEMO ${sel.length - off}.`);

if (flags.has('--streets')) {
  for (const r of sel) {
    console.log(`\n${r.shortName} [${r.status}]`);
    if (r.statusReason) console.log(`  причина: ${r.statusReason}`);
    console.log('  гранични (официален текст):');
    for (const s of r.streets) console.log(`    - ${s}`);
    if (r.innerStreets) {
      console.log(`  вътрешни по извод от OSM (${r.innerStreets.length}${r.innerUnnamed ? `, + ${r.innerUnnamed} безименни пътя` : ''}):`);
      console.log(r.innerStreets.length ? `    ${r.innerStreets.join(', ')}` : '    -');
      if (r.contourStreets?.length) console.log(`  по контура (гранични на съседна зона): ${r.contourStreets.join(', ')}`);
    }
    for (const b of r.bridges) console.log(`  дупка в OSM: ${b.street}, ${b.lengthM} м, https://www.openstreetmap.org/?mlat=${((b.from[1] + b.to[1]) / 2).toFixed(6)}&mlon=${((b.from[0] + b.to[0]) / 2).toFixed(6)}#map=19/${((b.from[1] + b.to[1]) / 2).toFixed(6)}/${((b.from[0] + b.to[0]) / 2).toFixed(6)}`);
  }
}
