#!/usr/bin/env node
// Генератор на приблизителни полигони за 14-те платени подзони на Бургас.
//
//   node scripts/burgas-zones/build.mjs --fetch   # сваля OSM данните (Overpass) в osm-cache.json
//   node scripts/burgas-zones/build.mjs           # строи prisma/data/burgas-zones.json от кеша
//   node scripts/burgas-zones/build.mjs --svg out.svg   # + SVG преглед (по желание)
//
// Метод: за всяка подзона е зададен подреден цикъл от гранични улици (по официалното описание на
// Общинско предприятие „Транспорт“). Улиците са графи от OSM пътищата (по име). За всеки две
// съседни улици се намират кандидат-ъгли (общ възел, геометрично пресичане или най-близки краища
// до 40 м), а с динамично програмиране се избира комбинацията с най-къс контур. Между ъглите се
// върви по най-късия път по графа на улицата. Резултатът е затворен пръстен.
// Данни: © OpenStreetMap contributors, ODbL.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pc from 'polyclip-ts';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(DIR, 'osm-cache.json');
const OUT = path.join(DIR, '..', '..', 'prisma', 'data', 'burgas-zones.json');
const GENERATED_AT = '2026-12-03';
const VERIFIED_AT = '2026-12-03';
/** Над толкова метра праволинейни връзки (през дупки в OSM) по граничния контур зоната се води DEMO (контурът не е изцяло по улици). */
const BRIDGE_OK_M = 40;
const RULES_BLUE_URL = 'https://www.transportburgas.bg/bg/правила-в-платени-зони-град-бургас';
const RULES_GREEN_URL = 'https://www.transportburgas.bg/bg/правила-в-зелена-зона-град-бургас';
const SMS_BLUE_URL = 'https://www.transportburgas.bg/bg/паркиране-чрез-sms-самотаксуване';
const SMS_GREEN_URL = 'https://www.transportburgas.bg/bg/зелена-зона-смс-таксуване';
const FAQ_BLUE_URL = 'https://www.transportburgas.bg/bg/често-задавани-въпроси';
const FAQ_GREEN_URL = 'https://www.transportburgas.bg/bg/често-задавани-въпроси-за-зелена-зона';
const HOLIDAYS_URL = 'https://www.transportburgas.bg/bg/почивни-дни-на-платените-зони-по-празниците';
const RESIDENT_BLUE_URL = 'https://www.transportburgas.bg/bg/паркиране-по-постоянно-местожителство';
const RESIDENT_GREEN_URL = 'https://www.transportburgas.bg/bg/Паркиране-по-постоянен-адрес';
const OFFICE_URL = 'https://www.transportburgas.bg/bg/паркиране-със-служебен-абонамент';
const ORDINANCE_URL = 'https://www.transportburgas.bg/tinymce/upload/blue zone/2021/naredba-sinya-zona 2021.docx';
const GREEN6_URL = 'https://www.transportburgas.bg/bg/започва-приема-на-документи-за-новата-6-подзона-от-зелената-зона';
/** Подзона Зелена 6: страницата обявява само прием на документи (без граници/улици/дата) — не може да се начертае. Вж. officialSource.green6 и docs/ZONES-REVIEW.md. */

const BLUE_URL = 'https://www.transportburgas.bg/bg/Обхват-на-платени-зони-в-град-Бургас';
const GREEN_URL = 'https://www.transportburgas.bg/bg/обхват-на-зелена-зона-в-град-бургас';

// ---------------------------------------------------------------- Overpass (--fetch)

const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
/** Междинен резултат от --fetch (при прекъсване пускането продължава оттам); изтрива се след успех. */
const PROGRESS = path.join(DIR, '.fetch-progress.json');
// Безименни пешеходни OSM пътища, от които се съставя осовата линия на „Александровска“ (в OSM централната ѝ част е без име/площен обект).
const ALEKSANDROVSKA_CHAIN = [26266005, 1326289008, 749931883, 1326302111, 1133927505, 1133927501];
const EXTRA_IDS = [...ALEKSANDROVSKA_CHAIN];
const BBOX = '42.480,27.440,42.540,27.510';
// Видове пътища с паркиране край бордюра. „service“ е нарочно изключен (паркинг пътеки — само вътре в официален паркинг, който е добавен като цял полигон).
const HIGHWAY_KINDS = ['residential', 'tertiary', 'secondary', 'primary', 'trunk', 'unclassified', 'living_street'];
const STREET_NAMES = [
  'Сан Стефано', 'Христо Ботев', 'Стефан Стамболов', 'Васил Левски', 'Княз Борис I', 'Уилям Гладстон',
  'Фердинандова', 'Апостол Карамитев', 'Александровска', 'Иван Вазов', 'Княгиня Мария Луиза', 'Хан Аспарух',
  'Цар Симеон I', 'Булаир', 'Пиротска', 'Славянска', 'Генерал Гурко', 'Демокрация', 'Струга', 'Одрин',
  'Тодор Александров', '24-ти черноморски пехотен полк', 'Места', 'Панайот Волов', 'Васил Петлешков',
  'Княз Александър Батенберг', '6-ти септември', 'Константин Фотинов', 'Поморийска', 'Царица Йоана',
];
// Малки заявки (големи заявки дават 504 на публичните огледала).
const QUERIES = {
  streets: `[out:json][timeout:60];way["highway"]["name"~"^(бул\\. )?(${STREET_NAMES.join('|')})$"](${BBOX});out geom;`,
  extra: `[out:json][timeout:60];way(id:${EXTRA_IDS.join(',')});out geom;`,
  areas: `[out:json][timeout:60];(way["amenity"="parking"](42.486,27.465,42.500,27.485);way["amenity"="parking"](42.500,27.450,42.520,27.480);way["amenity"="parking"](42.515,27.465,42.540,27.495);way["amenity"="parking"](42.500,27.478,42.520,27.510);way["place"="square"](${BBOX});way["highway"="pedestrian"]["area"="yes"](${BBOX});way["natural"="beach"]["name"="Северен Плаж"](${BBOX}););out geom;`,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOverpass(query) {
  let lastErr;
  for (const url of [...ENDPOINTS, ...ENDPOINTS, ...ENDPOINTS, ...ENDPOINTS]) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': 'parking-zones-research/0.1', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(110_000),
      });
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      return (await res.json()).elements;
    } catch (e) {
      lastErr = e;
      console.error('fetch неуспешен:', e.message);
      await sleep(4000);
    }
  }
  throw lastErr;
}

async function doFetch() {
  const pick = (e) => ({ id: e.id, tags: e.tags, geometry: e.geometry });
  const st = fs.existsSync(PROGRESS) ? JSON.parse(fs.readFileSync(PROGRESS, 'utf8')) : { tiles: {} };
  const save = () => fs.writeFileSync(PROGRESS, JSON.stringify(st));
  if (!st.streets) { st.streets = (await fetchOverpass(QUERIES.streets)).map(pick); save(); await sleep(1500); }
  if (!st.areas) { st.areas = (await fetchOverpass(QUERIES.areas)).map(pick); save(); await sleep(1500); }
  if (!st.extra) { st.extra = (await fetchOverpass(QUERIES.extra)).map(pick); save(); await sleep(1500); }
  // Всички пътища, годни за паркиране край бордюра — на малки плочки (вътрешните улици на подзоните).
  for (let la = 42.482; la < 42.538; la += 0.014) {
    for (let lo = 27.445; lo < 27.505; lo += 0.02) {
      const bb = [la, lo, la + 0.014, lo + 0.02].map((v) => v.toFixed(3)).join(',');
      if (st.tiles[bb]) continue;
      const els = await fetchOverpass(`[out:json][timeout:60];way["highway"~"^(${HIGHWAY_KINDS.join('|')})$"](${bb});out geom;`);
      st.tiles[bb] = els.map(pick);
      save();
      await sleep(1500);
    }
  }
  if (!st.station) {
    const stationEls = await fetchOverpass(`[out:json][timeout:60];nwr["railway"="station"](${BBOX});out center;`);
    st.station = stationEls.map((e) => ({ id: e.id, tags: e.tags, center: e.center ?? { lat: e.lat, lon: e.lon } }));
    save();
  }
  const highways = new Map();
  for (const els of Object.values(st.tiles)) for (const e of els) highways.set(e.id, e);
  fs.writeFileSync(
    CACHE,
    JSON.stringify({ fetchedAt: new Date().toISOString().slice(0, 10), streets: st.streets, areas: st.areas, extra: st.extra, highways: [...highways.values()], station: st.station }),
  );
  fs.rmSync(PROGRESS);
  console.log(`кеш: ${st.streets.length} улични пътя, ${st.areas.length} площни обекта, ${highways.size} пътя за паркиране -> ${CACHE}`);
}

// ---------------------------------------------------------------- Геометрия (локални метри)

const LAT0 = 42.5, LON0 = 27.46;
const KY = 111_320, KX = KY * Math.cos((LAT0 * Math.PI) / 180);
const toXY = (lat, lon) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const toLL = ([x, y]) => [LON0 + x / KX, LAT0 + y / KY]; // [lng, lat]
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r6 = (n) => Math.round(n * 1e6) / 1e6;

const signedArea = (r) => {
  let s = 0;
  for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
  return s / 2;
};

function segInter(p, p2, q, q2) {
  const d1x = p2[0] - p[0], d1y = p2[1] - p[1], d2x = q2[0] - q[0], d2y = q2[1] - q[1];
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((q[0] - p[0]) * d2y - (q[1] - p[1]) * d2x) / den;
  const u = ((q[0] - p[0]) * d1y - (q[1] - p[1]) * d1x) / den;
  const e = 1e-6;
  if (t <= e || t >= 1 - e || u <= e || u >= 1 - e) return null;
  return [p[0] + t * d1x, p[1] + t * d1y, t, u];
}

function pointSegDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  const q = [a[0] + t * dx, a[1] + t * dy];
  return { d: dist(p, q), t, q };
}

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
  for (let i = 0; i < ring.length - 1; i++) best = Math.min(best, pointSegDist(p, ring[i], ring[i + 1]).d);
  return best;
}

/** Има ли самопресичане (ръбове, които се пресичат собствено, или допират не-съседни ръбове). */
function selfIntersects(ring) {
  const n = ring.length - 1;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segInter(ring[i], ring[i + 1], ring[j], ring[j + 1])) return [i, j];
    }
  }
  return null;
}

// ---------------------------------------------------------------- Графи на улиците

class Graph {
  constructor(name) {
    this.name = name;
    this.nodes = new Map(); // key -> [x, y]
    this.edges = []; // {a, b, way}
    this.cache = new Map();
  }
  addNode(key, xy) {
    if (!this.nodes.has(key)) this.nodes.set(key, xy);
  }
  addWay(pts, way) {
    // pts: [{key, xy}]
    for (const p of pts) this.addNode(p.key, p.xy);
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i].key !== pts[i + 1].key) this.edges.push({ a: pts[i].key, b: pts[i + 1].key, way });
    }
  }
  split(ei, key, xy) {
    const e = this.edges[ei];
    this.addNode(key, xy);
    this.edges.splice(ei, 1, { a: e.a, b: key, way: e.way }, { a: key, b: e.b, way: e.way });
    this.cache.clear();
  }
  /** Свързва разкъсани улици (малки дупки в OSM): край на компонента -> най-близък възел на друг компонент до maxGap м. */
  bridgeGaps(maxGap) {
    for (let round = 0; round < 6; round++) {
      const comp = new Map();
      const adj = new Map();
      for (const e of this.edges) {
        (adj.get(e.a) ?? adj.set(e.a, []).get(e.a)).push(e.b);
        (adj.get(e.b) ?? adj.set(e.b, []).get(e.b)).push(e.a);
      }
      let c = 0;
      for (const k of adj.keys()) {
        if (comp.has(k)) continue;
        const st = [k];
        comp.set(k, c);
        while (st.length) for (const v of adj.get(st.pop())) if (!comp.has(v)) { comp.set(v, c); st.push(v); }
        c++;
      }
      if (c < 2) return;
      const deg = this.degree();
      let best = null;
      for (const [k, d] of deg) {
        if (d !== 1) continue;
        for (const [k2, p2] of this.nodes) {
          if (comp.get(k2) === comp.get(k) || !comp.has(k2)) continue;
          const dd = dist(this.nodes.get(k), p2);
          if (dd <= maxGap && (!best || dd < best.dd)) best = { k, k2, dd };
        }
      }
      if (!best) return;
      this.edges.push({ a: best.k, b: best.k2, way: null });
      this.cache.clear();
    }
  }
  degree() {
    const d = new Map();
    for (const e of this.edges) {
      d.set(e.a, (d.get(e.a) ?? 0) + 1);
      d.set(e.b, (d.get(e.b) ?? 0) + 1);
    }
    return d;
  }
  /** Дейкстра от src: {dist, prev}. */
  from(src) {
    if (this.cache.has(src)) return this.cache.get(src);
    const adj = new Map();
    for (const e of this.edges) {
      const w = dist(this.nodes.get(e.a), this.nodes.get(e.b));
      if (!adj.has(e.a)) adj.set(e.a, []);
      if (!adj.has(e.b)) adj.set(e.b, []);
      adj.get(e.a).push([e.b, w, e.way]);
      adj.get(e.b).push([e.a, w, e.way]);
    }
    const d = new Map([[src, 0]]);
    const prev = new Map();
    const done = new Set();
    for (;;) {
      let u = null, best = Infinity;
      for (const [k, v] of d) if (!done.has(k) && v < best) { best = v; u = k; }
      if (u === null) break;
      done.add(u);
      for (const [v, w, way] of adj.get(u) ?? []) {
        if (d.get(v) === undefined || best + w < d.get(v)) { d.set(v, best + w); prev.set(v, [u, way]); }
      }
    }
    const res = { d, prev };
    this.cache.set(src, res);
    return res;
  }
  path(src, dst) {
    const { prev } = this.from(src);
    const keys = [dst], ways = [];
    for (let k = dst; k !== src; ) {
      const [p, w] = prev.get(k);
      keys.push(p); ways.push(w); k = p;
    }
    return { keys: keys.reverse(), ways };
  }
}

const normName = (n) => n.replace(/^бул\.\s*/, '');
const SKIP_HIGHWAY = new Set(['footway', 'path', 'steps', 'cycleway', 'track', 'proposed', 'construction']);
const nodeKey = (p) => `${p.lat}/${p.lon}`;

function loadGraphs(cache) {
  const graphs = new Map();
  for (const w of cache.streets) {
    if (SKIP_HIGHWAY.has(w.tags.highway)) continue;
    const name = normName(w.tags.name);
    if (name === 'Александровска') continue;
    if (!graphs.has(name)) graphs.set(name, new Graph(name));
    graphs.get(name).addWay(w.geometry.map((p) => ({ key: nodeKey(p), xy: toXY(p.lat, p.lon) })), w.id);
  }
  for (const g of graphs.values()) g.bridgeGaps(25);
  // „Александровска“: осова линия от безименни пешеходни пътища (ред по ALEKSANDROVSKA_CHAIN).
  {
    const g = new Graph('Александровска');
    const byId = new Map(cache.extra.map((w) => [w.id, w]));
    let prev = null;
    for (const id of ALEKSANDROVSKA_CHAIN) {
      let pts = byId.get(id).geometry.map((p) => ({ key: nodeKey(p), xy: toXY(p.lat, p.lon) }));
      if (prev && dist(prev.xy, pts[0].xy) > dist(prev.xy, pts[pts.length - 1].xy)) pts = pts.reverse();
      if (prev && prev.key !== pts[0].key) pts = [prev, ...pts];
      g.addWay(pts, id);
      prev = pts[pts.length - 1];
    }
    graphs.set('Александровска', g);
  }
  // Пешеходни площи/площади и паркинги — затворени графи по контура им.
  for (const w of cache.areas) {
    const g = new Graph(`way:${w.id}`);
    g.closed = true;
    g.addWay(w.geometry.map((p) => ({ key: nodeKey(p), xy: toXY(p.lat, p.lon) })), w.id);
    graphs.set(g.name, g);
  }
  return graphs;
}

/** Вмъква общи възли там, където две улици се пресичат геометрично без общ OSM възел. */
function addCrossings(A, B) {
  if (A === B) return;
  for (let guard = 0; guard < 200; guard++) {
    let hit = null;
    outer: for (let i = 0; i < A.edges.length; i++) {
      const ea = A.edges[i];
      const a1 = A.nodes.get(ea.a), a2 = A.nodes.get(ea.b);
      for (let j = 0; j < B.edges.length; j++) {
        const eb = B.edges[j];
        const x = segInter(a1, a2, B.nodes.get(eb.a), B.nodes.get(eb.b));
        if (x) { hit = [i, j, x]; break outer; }
      }
    }
    if (!hit) return;
    const [i, j, x] = hit;
    const key = `X${x[0].toFixed(2)}_${x[1].toFixed(2)}`;
    A.split(i, key, [x[0], x[1]]);
    B.split(j, key, [x[0], x[1]]);
  }
}

const NEAR_MISS_M = 60;

/** Кандидат-ъгли между две улици: общи възли, иначе най-близки краища (до NEAR_MISS_M). */
function cornerCandidates(A, B, maxGap = NEAR_MISS_M) {
  addCrossings(A, B);
  const shared = [...A.nodes.keys()].filter((k) => B.nodes.has(k));
  if (shared.length) return shared.map((k) => ({ a: k, b: k, gap: 0 }));
  const cands = [];
  const endsOf = (g) => (g.closed ? [...g.nodes.keys()] : [...g.degree()].filter(([, d]) => d === 1).map(([k]) => k));
  const tryEnds = (X, Y, flip) => {
    for (const k of endsOf(X)) {
      const p = X.nodes.get(k);
      let best = null;
      for (let ei = 0; ei < Y.edges.length; ei++) {
        const e = Y.edges[ei];
        const r = pointSegDist(p, Y.nodes.get(e.a), Y.nodes.get(e.b));
        if (!best || r.d < best.d) best = { ...r, ei };
      }
      if (!best || best.d > maxGap) continue;
      cands.push({ k, ei: best.ei, q: best.q, t: best.t, d: best.d, flip, X, Y });
    }
  };
  tryEnds(A, B, false);
  tryEnds(B, A, true);
  cands.sort((x, y) => x.d - y.d);
  const out = [];
  for (const c of cands.slice(0, 8)) {
    const e = c.Y.edges[c.ei];
    let yk;
    if (c.t <= 1e-6) yk = e.a;
    else if (c.t >= 1 - 1e-6) yk = e.b;
    else {
      yk = `P${c.q[0].toFixed(2)}_${c.q[1].toFixed(2)}`;
      if (!c.Y.nodes.has(yk)) c.Y.split(c.ei, yk, c.q);
    }
    out.push(c.flip ? { a: yk, b: c.k, gap: c.d } : { a: c.k, b: yk, gap: c.d });
  }
  return out;
}

/** Динамично програмиране по цикъла: най-къс контур. Връща {corners, cost}. */
function solveCycle(graphs, gaps = []) {
  const n = graphs.length;
  const cands = graphs.map((g, i) => cornerCandidates(g, graphs[(i + 1) % n], gaps[i] ?? NEAR_MISS_M));
  cands.forEach((c, i) => {
    if (!c.length) throw new Error(`няма ъгъл между „${graphs[i].name}“ и „${graphs[(i + 1) % n].name}“`);
  });
  let best = null;
  for (const first of cands[n - 1]) {
    // dp[i][k] = най-малка цена до ъгъл i (кандидат k), започвайки от first
    let layer = [{ cost: 0, from: null, c: first }]; // „ъгъл“ n-1 = first
    const trail = [layer];
    for (let i = 0; i < n; i++) {
      const g = graphs[i];
      const next = [];
      const targets = i === n - 1 ? [first] : cands[i];
      for (const t of targets) {
        let bc = Infinity, bf = null;
        for (const prev of layer) {
          const d = g.from(prev.c.b).d.get(t.a);
          if (d === undefined) continue;
          const cost = prev.cost + d + t.gap;
          if (cost < bc) { bc = cost; bf = prev; }
        }
        if (bf) next.push({ cost: bc, from: bf, c: t });
      }
      layer = next;
      trail.push(layer);
      if (!layer.length) break;
    }
    if (!layer.length) continue;
    const fin = layer[0];
    if (!best || fin.cost < best.cost) best = fin;
  }
  if (!best) throw new Error('цикълът не се затваря: ' + graphs.map((g) => g.name).join(' → '));
  // възстановяване на ъглите: best.c = first (ъгъл n-1), назад през from
  const corners = [];
  for (let node = best, i = n - 1; node.from; node = node.from, i--) corners[i] = node.c;
  corners[n - 1] = best.c;
  return { corners, cost: best.cost };
}

function buildRing(graphs, corners) {
  const n = graphs.length;
  const pts = [], ways = new Set(), bridges = [];
  // bridgeM = дължина на отсечките, които НЕ са по OSM път (праволинейни връзки през дупки в OSM) + пропуските при ъглите
  let bridgeM = corners.reduce((s, c) => s + (c.gap ?? 0), 0);
  for (let i = 0; i < n; i++) {
    const c = corners[i];
    if (c.gap > 0.5) {
      bridges.push({ street: `${graphs[i].name} → ${graphs[(i + 1) % n].name}`, lengthM: Math.round(c.gap), from: toLL(graphs[i].nodes.get(c.a)).map(r6), to: toLL(graphs[(i + 1) % n].nodes.get(c.b)).map(r6) });
    }
    const start = corners[(i - 1 + n) % n].b, end = corners[i].a;
    const { keys, ways: w } = graphs[i].path(start, end);
    w.forEach((x) => x !== null && ways.add(x));
    w.forEach((x, k) => {
      if (x !== null) return;
      const [p, q] = [graphs[i].nodes.get(keys[k]), graphs[i].nodes.get(keys[k + 1])];
      bridgeM += dist(p, q);
      bridges.push({ street: graphs[i].name, lengthM: Math.round(dist(p, q)), from: toLL(p).map(r6), to: toLL(q).map(r6) });
    });
    for (const k of keys) pts.push(graphs[i].nodes.get(k));
  }
  return { pts, ways, bridgeM, bridges };
}

// ---------------------------------------------------------------- Зони

const ring = (pts) => {
  const r = [];
  for (const p of pts) if (!r.length || dist(r[r.length - 1], p) > 0.05) r.push(p);
  if (dist(r[0], r[r.length - 1]) > 0.05) r.push(r[0]);
  else r[r.length - 1] = r[0];
  return r;
};

const park = (id) => `way:${id}`;

// ЦИКЪЛ = подредена обиколка на зоната (виж коментарите за приближенията в `approximation`).
const ZONES = [
  { key: 'burgas-blue-1', color: 'blue', n: 1, district: 'Център', districtEn: 'Centre',
    boundary: 'бул. „Сан Стефано“, ул. „Христо Ботев“, бул. „Стефан Стамболов“, ул. „Левски“',
    cycle: ['Сан Стефано', 'Стефан Стамболов', 'Васил Левски', 'Христо Ботев'], approximation: '' },
  { key: 'burgas-blue-2', color: 'blue', n: 2, district: 'Център', districtEn: 'Centre',
    boundary: 'ул. „Княз Борис I“, ул. „Уилям Гладстон“, ул. „Фердинандова“, ул. „Апостол Карамитев“, ул. „Александровска“',
    cycle: ['Княз Борис I', 'Александровска', 'Фердинандова', 'Уилям Гладстон'], approximation: '' },
  { key: 'burgas-blue-3', color: 'blue', n: 3, district: 'Център – гарата', districtEn: 'Centre – railway station',
    boundary: 'ул. „Фердинандова“, ул. „Уилям Гладстон“, бул. „Иван Вазов“, паркинг до Ж.П. Гара, ул. „Александровска“ до ул. „Фердинандова“',
    cycle: ['Фердинандова', 'Уилям Гладстон', 'Иван Вазов', 'Александровска'], stationParking: 160, approximation: '' },
  { key: 'burgas-blue-4', color: 'blue', n: 4, district: 'Център', districtEn: 'Centre',
    boundary: 'ул. „Княз Борис I“, бул. „Мария Луиза“, бул. „Иван Вазов“, ул. „Уилям Гладстон“',
    cycle: ['Княз Борис I', 'Княгиня Мария Луиза', 'Иван Вазов', 'Уилям Гладстон'], approximation: '' },
  { key: 'burgas-blue-5', color: 'blue', n: 5, district: 'Център', districtEn: 'Centre',
    boundary: 'ул. „Хан Аспарух“, ул. „Цар Симеон I“, бул. „Булаир“, площад „Царица Йоана“, ул. „Александровска“ до ул. „Хан Аспарух“',
    cycle: ['Хан Аспарух', 'Цар Симеон I', { s: 'Булаир', gap: 300 }, { s: park(1356772847), gap: 300 }, 'Александровска'], approximation: '' },
  { key: 'burgas-blue-6', color: 'blue', n: 6, district: 'Център', districtEn: 'Centre',
    boundary: 'ул. „Пиротска“, бул. „Стефан Стамболов“, ул. „Славянска“, ул. „Хан Аспарух“, ул. „Цар Симеон I“, ул. „Генерал Гурко“, бул. „Демокрация“, бул. „Сан Стефано“',
    cycle: ['Стефан Стамболов', 'Славянска', 'Хан Аспарух', 'Цар Симеон I', 'Генерал Гурко', 'Демокрация', 'Сан Стефано'], approximation: '' },
  { key: 'burgas-blue-7', color: 'blue', n: 7, district: 'Възраждане', districtEn: 'Vazrazhdane',
    boundary: 'бул. „Сан Стефано“, бул. „Демокрация“, бул. „Стефан Стамболов“',
    cycle: ['Сан Стефано', 'Демокрация', 'Стефан Стамболов'], approximation: '' },
  { key: 'burgas-blue-8', color: 'blue', n: 8, district: 'Възраждане', districtEn: 'Vazrazhdane',
    boundary: 'бул. „Сан Стефано“, бул. „Стефан Стамболов“, бул. „Струга“, ул. „Одрин“',
    cycle: ['Сан Стефано', 'Стефан Стамболов', 'Струга', 'Одрин'], approximation: '' },
  { key: 'burgas-blue-9', color: 'blue', n: 9, district: 'Възраждане', districtEn: 'Vazrazhdane',
    boundary: 'бул. „Сан Стефано“, ул. „Одрин“, бул. „Тодор Александров“',
    cycle: ['Сан Стефано', 'Одрин', 'Тодор Александров'], approximation: '' },
  { key: 'burgas-green-1', color: 'green', n: 1, district: 'Морска градина', districtEn: 'Sea Garden',
    boundary: 'ул. „Генерал Гурко“, бул. „Демокрация“, ул. „Цар Симеон I“',
    cycle: ['Генерал Гурко', 'Демокрация', 'Цар Симеон I'], approximation: '' },
  { key: 'burgas-green-2', color: 'green', n: 2, district: 'Лазур', districtEn: 'Lazur',
    boundary: 'ул. „24-ти черноморски пехотен полк“, ул. „Места“, бул. „Демокрация“',
    cycle: ['24-ти черноморски пехотен полк', 'Места', 'Демокрация'], approximation: '' },
  { key: 'burgas-green-3', color: 'green', n: 3, district: 'Лазур', districtEn: 'Lazur',
    boundary: 'ул. „Места“, ул. „24-ти черноморски пехотен полк“, ул. „Панайот Волов“, паркинг блок №52 в ж.к. „Лазур“, ул. „Васил Петлешков“, бул. „Демокрация“',
    cycle: ['Места', '24-ти черноморски пехотен полк', { s: 'Панайот Волов', gap: 300 }, { s: 'Васил Петлешков', gap: 300 }, 'Демокрация'], approximation: '' },
  { key: 'burgas-green-4', color: 'green', n: 4, district: 'Морска градина', districtEn: 'Sea Garden',
    boundary: 'ул. „Княз Александър Батенберг“, ул. „6-ти септември“, ул. „Цар Симеон I“, бул. „Булаир“, ул. „К. Фотинов“',
    cycle: ['Цар Симеон I', 'Булаир', 'Константин Фотинов', 'Княз Александър Батенберг'], approximation: '' },
  { key: 'burgas-green-5', color: 'green', n: 5,
    boundary: 'ул. „Поморийска“ и паркинг „Северен плаж“',
    corridor: { street: 'Поморийска', half: 22 }, parkings: [40451145] },
];


// ---------------------------------------------------------------- Правила (само от официалните страници на ОП „Транспорт“)

const wk = (from, to, days) => Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, days.includes(d) ? [{ from, to }] : []]));
const WORKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri'];
const ALLDAYS = [...WORKDAYS, 'sat', 'sun'];

function rulesFor(z) {
  const blue = z.color === 'blue';
  const common = {
    currency: 'EUR',
    priceCentsPerHour: 100,
    priceText: '1,00 € (1,96 лв) за 1 час престой, с ДДС',
    stepMinutes: 60,
    maxStayMinutes: null,
    maxStayNote: 'Официалните страници не определят максимален престой (всяко SMS или талон удължава времето; SMS преди изтичане добавя още 1 час).',
    timeZone: 'Europe/Sofia',
    freeOnPublicHolidays: true,
    extraFreeDates: [],
    holidayNote: blue
      ? 'Наредбата (чл. 3, ал. 2) определя платено паркиране „в работни дни“, т.е. празниците са безплатни. ОП „Транспорт“ обявява и конкретни дни без платено паркиране (напр. 24, 25, 26.12 и 01.01.2025 г.).'
      : 'Наредбата (чл. 3, ал. 3) определя Зелената зона „от понеделник до неделя, с изключение на официални празници“ — празниците са безплатни. ОП „Транспорт“ обявява и конкретни дни без платено паркиране (напр. 24, 25, 26.12 и 01.01.2025 г.).',
    sms: {
      number: blue ? '1356' : '1357',
      format: '{plate}',
      offHoursFormat: '+{plate}',
      minutesPerMessage: 60,
      note: 'SMS с държавния регистрационен номер (на латиница, главни или малки букви, без интервали); 1 SMS = 1 час, цената на SMS-а е 1,00 € плюс таксата на оператора. Извън работно време „+“ пред номера натрупва времето за следващия работен ден. SMS към 1357 важи само за Зелената зона, към 1356 — само за Синята.',
    },
    otherPayment: blue
      ? ['паркомати Presto 600 (монети и предплатени карти, без ресто; извън работно време талонът важи за следващия работен ден)', 'мобилни приложения PayPark, Urbo Parking (правила), Mpark/UrboCity (SMS страница)']
      : ['паркомати Presto 600', 'мобилни приложения Mpark, PayPark, UrboCity (страница за SMS таксуване)'],
    subscriptions: [
      {
        name: blue ? 'Стикер по постоянен адрес (локално паркиране)' : 'Стикер по постоянен адрес (локално паркиране)',
        priceText: '30,00 € (58,67 лв) годишно за 1-ви автомобил, 60,00 € (117,35 лв) за 2-ри; до 2 автомобила на жилище; важи само в подзоната на постоянния адрес',
        url: blue ? RESIDENT_BLUE_URL : RESIDENT_GREEN_URL,
      },
      { name: 'Служебен абонамент (юридически лица, по договор)', priceText: 'размер по решение на Общинския съвет (не е публикуван на страницата)', url: OFFICE_URL },
      { name: 'Карта за паркомат (търговци, свободни професии и др.)', priceText: 'не е публикувана', url: 'https://www.transportburgas.bg/bg/паркиране-с-еднократен-талон-от-паркинг-автомат-presto-600' },
    ],
    exceptions: [
      'Безплатен стикер за електромобили (заявление; важи в цялата платена зона)',
      'Преференциално паркиране за хора с трайни увреждания (карта, места по чл. 99а ЗДвП)',
      'Освободени са МПС със специален режим (линейки и др., чл. 5, ал. 3 от наредбата)',
      'Режимът важи за МПС до 2,5 т и автобуси до 12 места (ЧЗВ)',
    ],
    sources: blue ? [RULES_BLUE_URL, SMS_BLUE_URL, FAQ_BLUE_URL, HOLIDAYS_URL, RESIDENT_BLUE_URL, ORDINANCE_URL, BLUE_URL] : [RULES_GREEN_URL, SMS_GREEN_URL, FAQ_GREEN_URL, HOLIDAYS_URL, RESIDENT_GREEN_URL, ORDINANCE_URL, GREEN_URL],
    verifiedAt: VERIFIED_AT,
    officialAsOf: '2024-05-07',
    verified: true,
    missing: [],
  };
  const schedule = blue
    ? { timeZone: 'Europe/Sofia', weekly: wk('09:00', '19:00', WORKDAYS), freeOnPublicHolidays: true, extraFreeDates: [] }
    : {
        timeZone: 'Europe/Sofia',
        weekly: wk('09:00', '19:00', WORKDAYS),
        seasons: [{ from: '05-01', to: '09-30', weekly: wk('11:00', '20:00', ALLDAYS) }],
        freeOnPublicHolidays: true,
        extraFreeDates: [],
      };
  return {
    ...common,
    schedule,
    hoursText: blue
      ? 'работни дни 09:00–19:00'
      : '01.05–30.09 всеки ден 11:00–20:00; 01.10–30.04 понеделник–петък 09:00–19:00 (ежегодно)',
  };
}

// Официалният текст „С граници“ и разчленението му (вж. страниците за обхват, състояние към 07.05.2024).
const street = (name, section) => ({ kind: 'street', name, ...(section ? { section } : {}) });
const STREETS = {
  'burgas-blue-1': [street('бул. „Сан Стефано“'), street('ул. „Христо Ботев“'), street('бул. „Стефан Стамболов“'), street('ул. „Левски“')],
  'burgas-blue-2': [street('ул. „Княз Борис I“'), street('ул. „Уилям Гладстон“'), street('ул. „Фердинандова“'), street('ул. „Апостол Карамитев“'), street('ул. „Александровска“')],
  'burgas-blue-3': [street('ул. „Фердинандова“'), street('ул. „Уилям Гладстон“'), street('бул. „Иван Вазов“'), { kind: 'parking', name: 'паркинг до Ж.П. Гара' }, street('ул. „Александровска“', 'до ул. „Фердинандова“')],
  'burgas-blue-4': [street('ул. „Княз Борис I“'), street('бул. „Мария Луиза“'), street('бул. „Иван Вазов“'), street('ул. „Уилям Гладстон“')],
  'burgas-blue-5': [street('ул. „Хан Аспарух“'), street('ул. „Цар Симеон I“'), street('бул. „Булаир“'), { kind: 'square', name: 'площад „Царица Йоана“' }, street('ул. „Александровска“', 'до ул. „Хан Аспарух“')],
  'burgas-blue-6': [street('ул. „Пиротска“'), street('бул. „Стефан Стамболов“'), street('ул. „Славянска“'), street('ул. „Хан Аспарух“'), street('ул. „Цар Симеон I“'), street('ул. „Генерал Гурко“'), street('бул. „Демокрация“'), street('бул. „Сан Стефано“'), street('ул. „Цар Симеон I“', 'до ул. „Пиротска“')],
  'burgas-blue-7': [street('бул. „Сан Стефано“'), street('бул. „Демокрация“'), street('бул. „Стефан Стамболов“', 'до бул. „Сан Стефано“')],
  'burgas-blue-8': [street('бул. „Сан Стефано“'), street('бул. „Стефан Стамболов“'), street('бул. „Струга“'), street('ул. „Одрин“', 'до бул. „Сан Стефано“')],
  'burgas-blue-9': [street('бул. „Сан Стефано“'), street('ул. „Одрин“'), street('бул. „Тодор Александров“', 'до бул. „Сан Стефано“')],
  'burgas-green-1': [street('ул. „Генерал Гурко“'), street('бул. „Демокрация“'), street('ул. „Цар Симеон I“', 'до ул. „Генерал Гурко“')],
  'burgas-green-2': [street('ул. „24-ти черноморски пехотен полк“'), street('ул. „Места“'), street('бул. „Демокрация“', 'до ул. „24-ти черноморски пехотен полк“')],
  'burgas-green-3': [street('ул. „Места“'), street('ул. „24-ти черноморски пехотен полк“'), street('ул. „Панайот Волов“'), { kind: 'parking', name: 'паркинг блок №52 в ж.к. „Лазур“' }, street('ул. „Васил Петлешков“'), street('бул. „Демокрация“', 'до ул. „Места“')],
  'burgas-green-4': [street('ул. „Княз Александър Батенберг“'), street('ул. „6-ти септември“'), street('ул. „Цар Симеон I“'), street('бул. „Булаир“'), street('ул. „К. Фотинов“', 'до ул. „Княз Александър Батенберг“')],
  'burgas-green-5': [street('ул. „Поморийска“'), { kind: 'parking', name: 'паркинг „Северен плаж“' }],
};

/** Неразрешени/несигурни елементи (правят зоната DEMO) — виж docs/ZONES-REVIEW.md. */
const UNRESOLVED = {
  'burgas-blue-3': ['„паркинг до Ж.П. Гара“: в OSM няма именуван паркинг — взети са всички OSM паркинги на ≤ 160 м от гарата (предположение)'],
  'burgas-blue-5': ['площад „Царица Йоана“: в OSM няма площад с това име — ползван е пешеходният полигон OSM way 1356772847 (предположение)'],
  'burgas-green-3': ['„паркинг блок №52 в ж.к. Лазур“: няма данни за номерата на блоковете в OSM — паркингът не е включен'],
  'burgas-green-5': ['„паркинг Северен плаж“: в OSM няма паркинг с това име — ползван е най-близкият, OSM way 40451145 „Капаните“ (предположение)'],
};

// ---------------------------------------------------------------- SVG преглед

function previewSvg(cache, results, view = [-1700, -2300, 4200, 4500], sc = 0.3) {
  const [x0, y0, x1, y1] = view; // метри
  const W = (x1 - x0) * sc, H = (y1 - y0) * sc;
  const P = ([x, y]) => `${((x - x0) * sc).toFixed(1)},${((y1 - y) * sc).toFixed(1)}`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#fff"/>`;
  for (const w of cache.streets) {
    s += `<polyline points="${w.geometry.map((p) => P(toXY(p.lat, p.lon))).join(' ')}" fill="none" stroke="#bbb" stroke-width="1"/>`;
  }
  for (const w of cache.areas) {
    if (w.tags.amenity === 'parking') s += `<polygon points="${w.geometry.map((p) => P(toXY(p.lat, p.lon))).join(' ')}" fill="#ddd"/>`;
  }
  for (const r of results) {
    const col = r.z.color === 'blue' ? '#1565c0' : '#2e7d32';
    const d = r.polys.map((poly) => poly.map((rg) => 'M' + rg.map(P).join('L') + 'Z').join('')).join('');
    s += `<path d="${d}" fill="${col}" fill-opacity="0.3" fill-rule="evenodd" stroke="${col}" stroke-width="1"/>`;
    const c = r.polys[0][0].reduce((a, p) => [a[0] + p[0] / r.polys[0][0].length, a[1] + p[1] / r.polys[0][0].length], [0, 0]);
    s += `<text x="${P(c).split(',')[0]}" y="${P(c).split(',')[1]}" font-size="16" font-weight="bold" fill="#000">${r.z.color[0].toUpperCase()}${r.z.n}</text>`;
  }
  return s + '</svg>';
}

// ---------------------------------------------------------------- Изход

// Забележки за приближенията по зони.
const APPROX = {
  'burgas-blue-1': 'Контурът следва осите на Сан Стефано, Христо Ботев, Стефан Стамболов и Васил Левски (в OSM „Левски“ е „Васил Левски“); Левски е ползвана само между Христо Ботев и Стамболов.',
  'burgas-blue-2': 'Север: Княз Борис I (OSM продължението му до Александровска е с 40-метрова дупка, свързана с права линия); изток: безименните пешеходни OSM пътища на Александровска; Апостол Карамитев е вътре в зоната, не е гранична линия.',
  'burgas-blue-3': 'Юг: бул. Иван Вазов; изток: Александровска до гарата; паркингът до Ж.П. гара (OSM паркинги на ~110 м от контура) НЕ е включен отделно — контурът свършва при Александровска/Иван Вазов, а площта пред гарата е в Синя 5; границите са по осите на улиците.',
  'burgas-blue-4': 'Север: Княз Борис I (OSM го прекъсва преди Мария Луиза — свързано с права линия); запад: Княгиня Мария Луиза (в OSM „бул. Мария Луиза“); приблизително по осите на улиците.',
  'burgas-blue-5': 'Площад „Царица Йоана“ не е самостоятелен обект в OSM — ползван е контурът на пешеходната зона пред гарата (OSM way 1356772847); връзката Булаир → площада е права линия.',
  'burgas-blue-6': 'Сложен контур (Пиротска и „Цар Симеон I до Пиротска“ са вътре в зоната, не гранични); граници по осите на Стамболов, Славянска, Хан Аспарух, Цар Симеон I, Ген. Гурко, Демокрация, Сан Стефано.',
  'burgas-blue-7': 'Дълъг триъгълник между Стамболов и Демокрация (двойни платна: избрано е по-близкото до зоната); отсечен от съседните зони при припокриване.',
  'burgas-blue-8': 'Граница по Сан Стефано, Стамболов, Струга и Одрин; връзките при прекъсвания в OSM са прави линии.',
  'burgas-blue-9': 'Триъгълник Сан Стефано – Одрин – Тодор Александров (по осите на улиците).',
  'burgas-green-1': 'Триъгълник Генерал Гурко – Демокрация – Цар Симеон I по осите на улиците.',
  'burgas-green-2': 'Граници по Демокрация, 24-ти черноморски пехотен полк и Места; Места в OSM е на прекъснати части (свързани с прави линии).',
  'burgas-green-3': 'Паркингът на блок №52 в ж.к. „Лазур“ не е идентифициран в OSM, затова не е включен отделно; Панайот Волов и Васил Петлешков са свързани с прави линии (сериозно приближение).',
  'burgas-green-4': '6-ти септември е тупик вътре в зоната, не гранична линия; граници: Цар Симеон I, Булаир, Константин Фотинов, Княз Александър Батенберг.',
  'burgas-green-5': 'Коридор ±22 м около цялата OSM част на ул. „Поморийска“ в града + паркинг „Капаните“ при Северен плаж (OSM way 40451145); зоната няма затворен улично-ограден контур.',
};

const META = {
  'burgas-blue-1': ['Център', 'Centre'], 'burgas-blue-2': ['Център', 'Centre'], 'burgas-blue-3': ['Център – гарата', 'Centre – railway station'],
  'burgas-blue-4': ['Център', 'Centre'], 'burgas-blue-5': ['Център – гарата', 'Centre – railway station'], 'burgas-blue-6': ['Център', 'Centre'],
  'burgas-blue-7': ['Център – север', 'Centre – north'], 'burgas-blue-8': ['Център – север', 'Centre – north'], 'burgas-blue-9': ['Център – север', 'Centre – north'],
  'burgas-green-1': ['Морска градина', 'Sea Garden'], 'burgas-green-2': ['Лазур', 'Lazur'], 'burgas-green-3': ['Лазур', 'Lazur'],
  'burgas-green-4': ['Морска градина', 'Sea Garden'], 'burgas-green-5': ['Северен плаж', 'North Beach'],
};

// ---------------------------------------------------------------- Последваща обработка (polyclip, локални метри)

/** Закръгляне на координатите до 1 см преди булевите операции (polyclip-ts пада при почти съвпадащи точки). */
const snap = (v) => Math.round(v * 100) / 100;
const snapPoly = (g) => (typeof g[0] === 'number' ? [snap(g[0]), snap(g[1])] : g.map(snapPoly));
const diff = (a, ...b) => pc.difference(snapPoly(a), ...b.map(snapPoly));
const inter = (a, ...b) => pc.intersection(snapPoly(a), ...b.map(snapPoly));
const toPoly = (r) => snapPoly([r]); // Polygon: [външен пръстен]
const mpArea = (poly) => Math.abs(signedArea(poly[0])) - poly.slice(1).reduce((s, h) => s + Math.abs(signedArea(h)), 0);

/** Най-голямата външна окръжност от MultiPolygon резултат. */
function largest(mp) {
  let best = null;
  for (const poly of mp) if (!best || mpArea(poly) > mpArea(best)) best = poly;
  return best ? best[0] : null;
}

/** Коридор около път: обединени правоъгълници по сегментите + осмоъгълници по възлите. */
function corridor(pts, half) {
  const parts = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const l = dist(a, b);
    if (l < 1e-6) continue;
    const nx = (-(b[1] - a[1]) / l) * half, ny = ((b[0] - a[0]) / l) * half;
    parts.push([[[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny], [a[0] + nx, a[1] + ny]]]);
  }
  for (const [x, y] of pts) {
    const oct = Array.from({ length: 8 }, (_, k) => [x + half * Math.cos((k * Math.PI) / 4), y + half * Math.sin((k * Math.PI) / 4)]);
    parts.push([[...oct, oct[0]]]);
  }
  return pc.union(...parts);
}

const orient = (r) => (signedArea(r) < 0 ? [...r].reverse() : r);

// ---------------------------------------------------------------- Ивици край улици (strips)

/** Половин ширина на лентата около оста на улицата (м). Улицата в Бургас е ~7 м платно + паркоместа по 2–2,5 м от двете страни
 * (≈ 11–12 м) + тротоар; 11 м от всяка страна покрива платното, паркоместата и тротоарите пред сградите (общо 22 м), без да влиза в съседните преки. */
const HALF_WIDTH_M = 11;
/** Допуск за опростяване (Дъглас–Пойкер) на контурите, м. */
const SIMPLIFY_TOL_M = 1.5;
/** Парчета и дупки под тези площи (м²) се махат (междублокови процепи, остатъци при изрязване). */
const MIN_PIECE_M2 = 150;
const MIN_HOLE_M2 = 80;
/** Пътищата, по които има паркиране (виж HIGHWAY_KINDS), без безименни „ключови“ случаи. */
const PARK_KINDS = new Set(HIGHWAY_KINDS);

/** union със закръглени координати; при грешка — поетапно по един полигон (грешните парчета се пропускат с предупреждение). */
const shift = (g, e) => (typeof g[0] === 'number' ? [g[0] + e, g[1] + e / 2] : g.map((x) => shift(x, e)));
function safeUnion(list) {
  const L = list.map(snapPoly);
  try { return pc.union(...L); } catch { /* по-долу */ }
  let acc = [];
  let skipped = 0;
  const skippedAt = [];
  for (const p of L) {
    let ok = false;
    // при грешка — повторен опит с мъничко отместване на парчето (0,03 м): степенуваните съвпадения са причина за „Unable to complete output ring“
    for (const eps of [0, 0.03, -0.03, 0.07]) {
      try { acc = acc.length ? pc.union(acc, snapPoly(shift(p, eps))) : pc.union(p); ok = true; break; } catch { /* следващ опит */ }
    }
    if (!ok) { skipped++; skippedAt.push(JSON.stringify(p).slice(0, 60)); }
  }
  if (skipped) console.warn(`union: пропуснати ${skipped} парчета: ${skippedAt.join(' ')}`);
  return acc;
}

/** Обединява много полигони на части (дървовидно), за да не забавя polyclip. */
function unionAll(list) {
  let cur = list;
  while (cur.length > 1) {
    const next = [];
    for (let i = 0; i < cur.length; i += 24) next.push(safeUnion(cur.slice(i, i + 24)));
    cur = next;
  }
  return cur[0] ?? [];
}

/** Дъглас–Пойкер за отворена верига. */
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let bi = -1, bd = tol;
    for (let i = a + 1; i < b; i++) {
      const d = pointSegDist(pts[i], pts[a], pts[b]).d;
      if (d > bd) { bd = d; bi = i; }
    }
    if (bi > 0) { keep[bi] = true; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Опростява затворен пръстен: котви са точките 0 и най-отдалечената от нея. */
function simplifyRing(closed, tol) {
  const pts = closed.slice(0, -1);
  if (pts.length < 6) return closed;
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) { const d = dist(pts[0], pts[i]); if (d > fd) { fd = d; far = i; } }
  const a = dp(pts.slice(0, far + 1), tol), b = dp([...pts.slice(far), pts[0]], tol);
  const out = [...a, ...b.slice(1, -1)];
  return out.length >= 3 ? [...out, out[0]] : closed;
}

/** Ивица около верига от точки: правоъгълници по отсечките + 12-ъгълници по възлите. */
function stripParts(pts, half) {
  const parts = [];
  const rr = half / Math.cos(Math.PI / 12);
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const l = dist(a, b);
    if (l < 1e-6) continue;
    const nx = (-(b[1] - a[1]) / l) * half, ny = ((b[0] - a[0]) / l) * half;
    parts.push([[[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny], [a[0] + nx, a[1] + ny]]]);
  }
  for (const [x, y] of pts) {
    const g = Array.from({ length: 12 }, (_, k) => [x + rr * Math.cos((k * Math.PI) / 6 + Math.PI / 12), y + rr * Math.sin((k * Math.PI) / 6 + Math.PI / 12)]);
    parts.push([[...g, g[0]]]);
  }
  return parts;
}

/** Реже верига по пръстен: връща подвериги, чиято средна точка е вътре в пръстена. */
function clipLineToRing(line, ringPts, margin = 0) {
  const out = [];
  let cur = [];
  const flush = () => { if (cur.length > 1) out.push(cur); cur = []; };
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const cuts = [0, 1];
    for (let j = 0; j < ringPts.length - 1; j++) {
      const x = segInter(a, b, ringPts[j], ringPts[j + 1]);
      if (x) cuts.push(x[2]);
    }
    cuts.sort((p, q) => p - q);
    for (let k = 0; k < cuts.length - 1; k++) {
      if (cuts[k + 1] - cuts[k] < 1e-9) continue;
      const p = [a[0] + (b[0] - a[0]) * cuts[k], a[1] + (b[1] - a[1]) * cuts[k]];
      const q = [a[0] + (b[0] - a[0]) * cuts[k + 1], a[1] + (b[1] - a[1]) * cuts[k + 1]];
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const inside = pointInRing(m, ringPts) || (margin > 0 && distToRing(m, ringPts) <= margin);
      if (inside) {
        if (!cur.length) cur.push(p);
        else if (dist(cur[cur.length - 1], p) > 0.01) { flush(); cur.push(p); }
        cur.push(q);
      } else flush();
    }
  }
  flush();
  return out;
}

const ringArea = (r) => Math.abs(signedArea(r));

/** Маха малки парчета и дупки, опростява. mp = polyclip MultiPolygon. */
function cleanMulti(mp, tol = SIMPLIFY_TOL_M) {
  const out = [];
  for (const poly of mp) {
    if (ringArea(poly[0]) < MIN_PIECE_M2) continue;
    const rings = [simplifyRing(poly[0], tol)];
    for (const h of poly.slice(1)) if (ringArea(h) >= MIN_HOLE_M2) rings.push(simplifyRing(h, tol));
    out.push(rings);
  }
  return out;
}

const multiArea = (mp) => mp.reduce((s, poly) => s + ringArea(poly[0]) - poly.slice(1).reduce((t, h) => t + ringArea(h), 0), 0);
const multiVerts = (mp) => mp.reduce((s, poly) => s + poly.reduce((t, r) => t + r.length - 1, 0), 0);
const inMulti = (p, mp) => mp.some((poly) => pointInRing(p, poly[0]) && !poly.slice(1).some((h) => pointInRing(p, h)));
const multiEdgeDist = (p, mp) => {
  let best = Infinity;
  for (const poly of mp) for (const r of poly) best = Math.min(best, distToRing(p, r));
  return best;
};

/**
 * Маха „шипове“ с нулева ширина и повторени точки, които остават след изрязването и закръглянето:
 * връх, при който контурът се връща назад почти по същата права (напр. A → B → A) — триъгълник под ~0,1 м².
 * Без това валидацията на приложението (src/lib/arcgis-geometry.ts) отхвърля пръстена като самопресичащ се.
 */
function removeSpikes(closed) {
  let pts = closed.slice(0, -1);
  let changed = true;
  while (changed && pts.length > 3) {
    changed = false;
    for (let i = 0; i < pts.length && pts.length > 3; i++) {
      const a = pts[(i - 1 + pts.length) % pts.length];
      const b = pts[i];
      const c = pts[(i + 1) % pts.length];
      const same = (p, q) => p[0] === q[0] && p[1] === q[1];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      const dot = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
      // повторена точка; или връщане назад с практически нулева площ (|cross| ≤ 2e-10 °² ≈ 1 м²)
      if (same(a, b) || same(b, c) || same(a, c) || (Math.abs(cross) <= 2e-10 && dot < 0)) {
        pts.splice(i, 1);
        changed = true;
        i--;
      }
    }
  }
  return [...pts, pts[0]];
}


function main() {
  if (!fs.existsSync(CACHE)) throw new Error('липсва osm-cache.json — пуснете с --fetch');
  const cache = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
  const graphs = loadGraphs(cache);
  const get = (n) => {
    const g = graphs.get(n);
    if (!g) throw new Error(`няма улица/обект „${n}“ в кеша`);
    return g;
  };
  const areaPoly = (id) => {
    const w = cache.areas.find((x) => x.id === id);
    return toPoly(w.geometry.map((p) => toXY(p.lat, p.lon)));
  };

  // 1) контури по улиците
  const results = [];
  for (const z of ZONES) {
    let rg, ways, bridgeM = 0, cl = null, bridges = [];
    if (z.corridor) {
      const g = get(z.corridor.street);
      const ends = [...g.degree()].filter(([, d]) => d === 1).map(([k]) => k);
      // двата най-отдалечени края
      let pair = null;
      for (const a of ends) for (const b of ends) {
        const d = dist(g.nodes.get(a), g.nodes.get(b));
        if (!pair || d > pair.d) pair = { a, b, d };
      }
      const { keys, ways: w } = g.path(pair.a, pair.b);
      ways = new Set(w.filter((x) => x !== null));
      cl = keys.map((k) => g.nodes.get(k));
      const mp = corridor(cl, z.corridor.half);
      rg = largest(mp);
    } else {
      const items = z.cycle.map((c) => (typeof c === 'string' ? { s: c } : c));
      const gs = items.map((c) => get(c.s));
      const { corners } = solveCycle(gs, items.map((c) => c.gap));
      const built = buildRing(gs, corners);
      ways = built.ways;
      bridgeM = built.bridgeM;
      bridges = built.bridges;
      rg = ring(built.pts);
    }
    // 2) присъединяване на паркинги (OSM полигони)
    let poly = toPoly(rg);
    for (const id of z.parkings ?? []) {
      const ap = areaPoly(id);
      const u = safeUnion([poly, ap]);
      if (u.length === 1) { poly = u[0]; ways.add(id); }
      else console.warn(`${z.key}: паркинг ${id} не се допира до контура — пропуснат`);
    }
    results.push({ z, poly, ways, bridgeM, bridges, cl, mainStreets: (z.cycle ?? [z.corridor?.street]).map((c) => (typeof c === 'string' ? c : c.s)) });
  }

  // 3) без припокриване: всяка следваща зона губи общата си част с предишните
  const placed = [];
  for (const r of results) {
    let mp = [r.poly];
    if (placed.length) mp = diff(mp[0], ...placed);
    const sorted = [...mp].sort((x, y) => mpArea(y) - mpArea(x));
    if (sorted[1] && mpArea(sorted[1]) > 500) console.warn(`${r.z.key}: отпадна парче ${mpArea(sorted[1]).toFixed(0)} м² след отрязване`);
    r.xy = orient(sorted[0][0]);
    placed.push(sorted[0]);
  }

  // 4) закръгляне до 6 знака и проверка
  for (const r of results) {
    const ll = r.xy.map(toLL).map(([a, b]) => [r6(a), r6(b)]);
    const out = [];
    for (const p of ll) if (!out.length || p[0] !== out[out.length - 1][0] || p[1] !== out[out.length - 1][1]) out.push(p);
    if (out[0][0] !== out.at(-1)[0] || out[0][1] !== out.at(-1)[1]) out.push(out[0]);
    r.ring = removeSpikes(out);
    r.rxy = out.map(([lng, lat]) => toXY(lat, lng));
    const si = selfIntersects(r.rxy);
    if (si) console.warn(`${r.z.key}: самопресичане ${si}`);
  }

  // ------------------------------------------------------------ Ивици около улиците (основният резултат)
  const kindOk = (w) => PARK_KINDS.has(w.tags.highway) && w.tags.access !== 'private' && w.tags.motor_vehicle !== 'no' && w.tags.area !== 'yes';
  const hwById = new Map();
  for (const w of [...(cache.highways ?? []), ...cache.streets]) if (kindOk(w) && !hwById.has(w.id)) hwById.set(w.id, w);
  const hw = [...hwById.values()].map((w) => {
    const raw = w.geometry.map((p) => toXY(p.lat, p.lon));
    return { id: w.id, name: w.tags.name ? normName(w.tags.name) : null, kind: w.tags.highway, raw, pts: dp(raw, 0.8) };
  });
  const station = (cache.station ?? []).find((e) => e.tags?.name === 'Централна гара Бургас');
  const stationXY = station ? toXY(station.center.lat, station.center.lon) : null;
  const centroidOf = (poly) => poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length], [0, 0]);

  // пешеходни OSM отсечки (безименните пътища на Александровска): без платена лента
  const pedSegs = [];
  for (const w of cache.extra) {
    if (!['pedestrian', 'footway'].includes(w.tags.highway)) continue;
    const pts = w.geometry.map((q) => toXY(q.lat, q.lon));
    for (let i = 0; i < pts.length - 1; i++) pedSegs.push([pts[i], pts[i + 1]]);
  }

  for (const r of results) {
    const z = r.z;
    const R = r.xy;
    const lines = [];
    const interiorLines = [];
    const fills = [];
    if (r.cl) {
      lines.push(r.cl);
    } else {
      // граничните улици: контурът върви по осите им, но не и по пешеходните отсечки на „Александровска“ (без коли и паркиране) —
      // те служат само за затваряне на контура
      let cur = [];
      for (let i = 0; i < R.length - 1; i++) {
        const m = [(R[i][0] + R[i + 1][0]) / 2, (R[i][1] + R[i + 1][1]) / 2];
        if (pedSegs.some(([a, b]) => pointSegDist(m, a, b).d < 2)) {
          r.pedExcludedM = (r.pedExcludedM ?? 0) + dist(R[i], R[i + 1]);
          if (cur.length > 1) lines.push(cur);
          cur = [];
        } else {
          if (!cur.length) cur.push(R[i]);
          cur.push(R[i + 1]);
        }
      }
      if (cur.length > 1) lines.push(cur);
      const names = new Set(r.mainStreets.filter((n) => !n.startsWith('way:')));
      for (const w of hw) {
        for (const sub of clipLineToRing(w.pts, R)) interiorLines.push({ w, sub });
        // другото платно на двойно-платнови гранични улици (до 45 м от контура)
        if (w.name && names.has(w.name)) {
          let cur = [];
          for (let i = 0; i < w.pts.length - 1; i++) {
            const m = [(w.pts[i][0] + w.pts[i + 1][0]) / 2, (w.pts[i][1] + w.pts[i + 1][1]) / 2];
            if (distToRing(m, R) <= 45) { if (!cur.length) cur.push(w.pts[i]); cur.push(w.pts[i + 1]); }
            else { if (cur.length > 1) lines.push(cur); cur = []; }
          }
          if (cur.length > 1) lines.push(cur);
        }
      }
    }
    for (const c of z.cycle ?? []) {
      const s = typeof c === 'string' ? c : c.s;
      if (s.startsWith('way:')) fills.push(areaPoly(Number(s.slice(4))));
    }
    for (const id of z.parkings ?? []) fills.push(areaPoly(id));
    if (z.stationParking && stationXY) {
      for (const a of cache.areas) {
        if (a.tags.amenity !== 'parking') continue;
        const p = toPoly(a.geometry.map((q) => toXY(q.lat, q.lon)));
        if (dist(centroidOf(p[0]), stationXY) <= z.stationParking) { fills.push(p); r.ways.add(a.id); r.stationParkings = [...(r.stationParkings ?? []), a.id]; }
      }
    }
    for (const { w } of interiorLines) r.ways.add(w.id);
    const parts = [...fills];
    for (const l of lines) parts.push(...stripParts(l, HALF_WIDTH_M));
    for (const { sub } of interiorLines) parts.push(...stripParts(sub, HALF_WIDTH_M));
    r.U = unionAll(parts);
    r.interiorLines = interiorLines;
    r.interiorM = interiorLines.reduce((s, { sub }) => s + sub.reduce((t, p, i) => (i ? t + dist(p, sub[i - 1]) : 0), 0), 0);
  }

  // Правило за собственост при припокриване на лентите на две подзони (i, j):
  //  1) частта, която попада в контура R на едната подзона, е нейна (всяка страна на обща гранична улица е на подзоната от тази страна);
  //  2) останалото (напр. гранична улица, изброена само от едната подзона, или кръстовище извън двата контура) — на подзоната с по-малък номер в списъка.
  for (const r of results) {
    const Ri = toPoly(r.xy);
    let P = r.U;
    for (const o of results) {
      if (o === r) continue;
      const both = inter(r.U, o.U);
      if (!both.length) continue;
      const Ro = toPoly(o.xy);
      let lose = inter(both, Ro);
      if (results.indexOf(o) < results.indexOf(r)) lose = lose.concat(diff(both, Ri, Ro));
      if (lose.length) P = diff(P, ...lose);
    }
    r.P = P;
  }

  // Почистване + опростяване; след опростяването отново изрязване (по реда), за да няма припокриване.
  const finals = [];
  for (const r of results) {
    let mp = cleanMulti(r.P);
    if (finals.length) {
      mp = cleanMulti(diff(mp, ...finals.map((f) => f.mp)));
    }
    mp = cleanMulti(pc.union(mp)); // нормализация
    r.mp = mp.sort((a, b) => ringArea(b[0]) - ringArea(a[0]));
    finals.push(r);
  }
  // Лентите на кръстовища с други подзони може да са дали парчета извън основната мрежа — оставяме само свързаното с най-голямото
  // (парче под MIN_PIECE_M2 вече е махнато); останалите парчета са реални отделни паркинги/улици.

  // закръгляне до 6 знака, ориентация (външни — обратно на часовника, дупки — по часовника), без повтарящи се точки
  const toGeoRing = (rg, ccw) => {
    const pts = [];
    for (const p of rg.map(toLL).map(([a, b]) => [r6(a), r6(b)])) {
      if (!pts.length || p[0] !== pts.at(-1)[0] || p[1] !== pts.at(-1)[1]) pts.push(p);
    }
    if (pts[0][0] !== pts.at(-1)[0] || pts[0][1] !== pts.at(-1)[1]) pts.push(pts[0]);
    const clean = removeSpikes(pts);
    if (new Set(clean.slice(0, -1).map((p) => p.join(','))).size < 3) return null;
    return signedArea(clean) > 0 === ccw ? clean : clean.reverse();
  };
  // Закръглява r.mp (xy, метри) до 6 знака и пресмята геометрията/статистиките; r.mp става точно това, което е в JSON.
  const finalize = (r) => {
    r.polys = r.mp
      .map((poly) => poly.map((rg, i) => toGeoRing(rg, i === 0)))
      .filter((poly) => poly[0])
      .map((poly) => poly.filter(Boolean));
    r.mp = r.polys.map((poly) => poly.map((rg) => rg.map(([lng, lat]) => toXY(lat, lng))));
    r.geometry = r.polys.length === 1 ? { type: 'Polygon', coordinates: r.polys[0] } : { type: 'MultiPolygon', coordinates: r.polys };
    r.areaM2 = Math.round(multiArea(r.mp));
    r.verts = multiVerts(r.mp);
    for (const poly of r.mp) for (const rg of poly) {
      const si = selfIntersects(rg);
      if (si) console.warn(`${r.z.key}: самопресичане ${si}`);
    }
  };
  /** Зоната, разширена с епсилон eps (м): обединение с ивици около всички ръбове на пръстените ѝ. */
  const grow = (mp, eps) => {
    const t0 = Date.now();
    const parts = [...mp];
    for (const poly of mp) for (const rg of poly) parts.push(...stripParts(rg, eps));
    const res = safeUnion(parts);
    if (process.env.ZDEBUG) console.log('grow', parts.length, Date.now() - t0, 'ms');
    return res;
  };
  const bboxXY = (mp) => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const poly of mp) for (const [x, y] of poly[0]) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    return b;
  };
  const bboxHit = (a, b, m) => a[0] <= b[2] + m && b[0] <= a[2] + m && a[1] <= b[3] + m && b[1] <= a[3] + m;
  // Същата мярка като в теста: пресичане в метри (lng·KX, lat·KY) върху точните координати от JSON.
  const asTestXY = (r) => r.polys.map((poly) => poly.map((rg) => rg.map(([lng, lat]) => [lng * KX, lat * KY])));
  const overlapM2 = () => {
    let tot = 0;
    for (let a = 0; a < results.length; a++) for (let b = a + 1; b < results.length; b++) {
      try { tot += multiArea(pc.intersection(asTestXY(results[a]), asTestXY(results[b]))); } catch { tot += 1; }
    }
    return tot;
  };
  for (const r of results) finalize(r);
  // Припокриване = 0: всяка следваща зона губи общата си част с предишните, РАЗШИРЕНИ с eps (> грешката от закръгляването ~0,11 м),
  // после се закръглява пак; при остатъчно пресичане eps расте. Между съседните зони остава невидима междина < 1 м.
  const original = results.map((r) => r.mp);
  for (const eps of [0.25, 0.4, 0.6, 1, 1.5, 2.5]) {
    const grown = [];
    results.forEach((r, k) => {
      r.mp = original[k];
      const bb = bboxXY(r.mp);
      // само предишни зони, чиито рамки са наблизо (останалите не могат да се припокриват)
      const near = results.slice(0, k).map((o, j) => ({ o, j })).filter(({ o }) => o.mp.length && bboxHit(bb, bboxXY(o.mp), eps + 1));
      if (near.length) {
        r.mp = cleanMulti(diff(r.mp, ...near.map(({ o, j }) => (grown[j] ??= grow(o.mp, eps)))), 0);
      }
      finalize(r);
    });
    const ov = overlapM2();
    if (ov === 0) { console.log(`припокриване 0 (eps ${eps} м)`); break; }
    console.warn(`eps ${eps} м: остатъчно припокриване ${ov} м²`);
  }

  // ------------------------------------------------------------ Контролни точки (за тестовете)
  const allMp = results.map((r) => r.mp);
  // вътре в зоната: връх от OSM оста на изброена улица (иначе — вътрешна улица), най-навътре в лентата
  for (const r of results) {
    const listed = new Set(r.mainStreets);
    const pick = (pred) => {
      let best = null;
      for (const w of hw) {
        if (!pred(w)) continue;
        for (const v of w.raw) {
          if (!inMulti(v, r.mp)) continue;
          const d = multiEdgeDist(v, r.mp);
          if (!best || d > best.d) best = { d, v, w };
        }
      }
      return best;
    };
    const mk = (b) => b && { street: b.w.name, osmWayId: b.w.id, point: toLL(b.v).map(r6), depthM: Math.round(b.d * 10) / 10 };
    r.sampleListed = mk(pick((w) => w.name && listed.has(w.name)));
    r.sampleInterior = mk(pick((w) => w.name && !listed.has(w.name)));
    if (!r.sampleListed && r.cl) r.sampleListed = mk(pick(() => true));
  }
  // извън зоните: връх от оста на улица на ≥ 40 м от лентите и контурите на всички подзони (и извън паркингови полигони), най-близо до зоната
  const ringsXY = results.map((r) => r.xy);
  const parkingPolys = cache.areas.filter((a) => a.tags.amenity === 'parking').map((a) => a.geometry.map((p) => toXY(p.lat, p.lon)));
  const farFromAll = new Map();
  for (const w of hw) {
    if (!w.name) continue;
    for (const v of w.raw) {
      let d = Math.min(...allMp.map((mp) => multiEdgeDist(v, mp)), ...ringsXY.map((rg) => distToRing(v, rg)));
      if (results.some((r) => inMulti(v, r.mp)) || ringsXY.some((rg) => pointInRing(v, rg))) d = -1;
      if (d >= 40 && parkingPolys.some((pp) => pointInRing(v, pp) || distToRing(v, pp) < 15)) d = -1;
      if (d >= 40) farFromAll.set(v, { w, d });
    }
  }
  for (const r of results) {
    let best = null;
    for (const [v, { w }] of farFromAll) {
      const d = multiEdgeDist(v, r.mp);
      if (!best || d < best.d) best = { d, v, w };
    }
    r.sampleUnpaid = best && { street: best.w.name, osmWayId: best.w.id, point: toLL(best.v).map(r6), distToZoneM: Math.round(best.d) };
  }

  // „Демо локация“: връх от оста на улица за коли (residential/tertiary/secondary), ≥ 5 м навътре в ОФИЦИАЛНА синя подзона
  // (предпочитани Синя 1 и 4), вътре в точно една зона, най-близо до Александровска
  const alek = get('Александровска');
  const alekDist = (p) => Math.min(...alek.edges.map((e) => pointSegDist(p, alek.nodes.get(e.a), alek.nodes.get(e.b)).d));
  const isOfficial = (r) => !(UNRESOLVED[r.z.key] ?? []).length && r.bridgeM <= BRIDGE_OK_M;
  let demo = null;
  for (const pref of [['burgas-blue-1', 'burgas-blue-4'], null]) {
    for (const r of results.filter((x) => x.z.color === 'blue' && isOfficial(x) && (!pref || pref.includes(x.z.key)))) {
      for (const w of hw) {
        if (!['residential', 'tertiary', 'secondary'].includes(w.kind) || !w.name) continue;
        for (const v of w.raw) {
          if (!inMulti(v, r.mp) || multiEdgeDist(v, r.mp) < 5 || results.some((o) => o !== r && inMulti(v, o.mp))) continue;
          const d = alekDist(v);
          if (!demo || d < demo.d) demo = { d, p: v, zone: r.z.key, street: w.name, osmWayId: w.id, kind: w.kind };
        }
      }
    }
    if (demo) break;
  }

  const svgIdx = process.argv.indexOf('--svg');
  if (svgIdx > 0) fs.writeFileSync(process.argv[svgIdx + 1], previewSvg(cache, results.map((r) => ({ ...r, polys: r.mp })), ...(process.argv.includes('--view') ? [process.argv[process.argv.indexOf('--view') + 1].split(',').map(Number), Number(process.argv[process.argv.indexOf('--view') + 2])] : [])));

  const zones = results.map((r) => {
    const z = r.z;
    const [district, districtEn] = META[z.key];
    const word = z.color === 'blue' ? ['Синя', 'Blue'] : ['Зелена', 'Green'];
    if (!r.sampleListed) throw new Error(`${z.key}: няма контролна точка`);
    const rules = rulesFor(z);
    const missing = [...rules.missing, ...(UNRESOLVED[z.key] ?? [])];
    const bridged = r.bridgeM > BRIDGE_OK_M;
    const status = missing.length === 0 && !bridged && rules.verified ? 'OFFICIAL' : 'DEMO';
    return {
      key: z.key,
      color: z.color,
      name: `${word[0]} зона – Подзона ${z.n}`,
      nameEn: `${word[1]} zone – Subzone ${z.n}`,
      shortName: `${word[0]} ${z.n}`,
      shortNameEn: `${word[1]} ${z.n}`,
      district,
      districtEn,
      boundary: z.boundary,
      streets: STREETS[z.key],
      sourceUrl: z.color === 'blue' ? BLUE_URL : GREEN_URL,
      dataStatus: status,
      statusReason: status === 'OFFICIAL'
        ? 'Правилата и улиците са по официалните страници на ОП „Транспорт“; геометрията е лента около улиците по OSM.'
        : [...missing, ...(bridged ? [`граничният контур съдържа ${Math.round(r.bridgeM)} м праволинейни връзки през дупки в OSM (праг ${BRIDGE_OK_M} м) — сверете на място`] : [])].join('; '),
      rules,
      approximation: APPROX[z.key],
      geometry: r.geometry,
      stats: { vertices: r.verts, polygons: r.polys.length, areaM2: r.areaM2, interiorStreetM: Math.round(r.interiorM ?? 0), bridgeM: Math.round(r.bridgeM), bridges: r.bridges, pedestrianExcludedM: Math.round(r.pedExcludedM ?? 0) },
      // legacy: затвореният контур по граничните улици (блоков полигон), ползван от по-старата версия на seed-а
      ring: r.ring,
      sampleInside: r.sampleListed.point,
      sampleListed: r.sampleListed,
      sampleInterior: r.sampleInterior,
      sampleUnpaid: r.sampleUnpaid,
      osmWayIds: [...r.ways].sort((a, b) => a - b),
    };
  });
  const json = {
    generatedAt: GENERATED_AT,
    geometrySource: `OpenStreetMap contributors (ODbL), via Overpass; strips of ±${HALF_WIDTH_M} m around the centrelines of the boundary streets and of all public streets inside each official boundary, plus named parkings`,
    method: { halfWidthM: HALF_WIDTH_M, simplifyToleranceM: SIMPLIFY_TOL_M, minPieceM2: MIN_PIECE_M2, minHoleM2: MIN_HOLE_M2, overlapRule: 'part inside a subzone boundary ring belongs to that subzone; the rest goes to the subzone with the lower list index', osmFetchedAt: cache.fetchedAt },
    officialSource: { blue: BLUE_URL, green: GREEN_URL, green6: { url: GREEN6_URL, note: 'Нова подзона Зелена 6: прием на документи за стикери; граници, улици и начална дата не са публикувани — не е включена' }, officialAsOf: '2024-05-07', verifiedAt: VERIFIED_AT },
    demoPoint: toLL(demo.p).map(r6),
    demoPointInfo: { zone: demo.zone, street: demo.street, osmWayId: demo.osmWayId, highway: demo.kind },
    zones,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(json) + '\n');

  for (const z of zones) {
    console.log(z.key.padEnd(15), z.dataStatus.padEnd(8), 'area', String(z.stats.areaM2).padStart(7), 'm²  verts', String(z.stats.vertices).padStart(5), ' polys', z.stats.polygons, ' bridge', z.stats.bridgeM, 'm  interior', z.stats.interiorStreetM, 'm');
  }
  console.log('demoPoint', json.demoPoint, 'in', demo.zone);
}

if (process.argv.includes('--fetch')) await doFetch();
else main();
