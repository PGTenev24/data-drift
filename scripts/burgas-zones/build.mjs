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
const GENERATED_AT = '2026-12-01';

const BLUE_URL = 'https://www.transportburgas.bg/bg/Обхват-на-платени-зони-в-град-Бургас';
const GREEN_URL = 'https://www.transportburgas.bg/bg/обхват-на-зелена-зона-в-град-бургас';

// ---------------------------------------------------------------- Overpass (--fetch)

const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
// Безименни пешеходни OSM пътища, от които се съставя осовата линия на „Александровска“ (в OSM централната ѝ част е без име/площен обект).
const ALEKSANDROVSKA_CHAIN = [26266005, 1326289008, 749931883, 1326302111, 1133927505, 1133927501];
const EXTRA_IDS = [...ALEKSANDROVSKA_CHAIN];
const BBOX = '42.480,27.440,42.540,27.510';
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

async function fetchOverpass(query) {
  let lastErr;
  for (const url of ENDPOINTS) {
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
    }
  }
  throw lastErr;
}

async function doFetch() {
  const pick = (e) => ({ id: e.id, tags: e.tags, geometry: e.geometry });
  const streets = (await fetchOverpass(QUERIES.streets)).map(pick);
  const areas = new Map();
  for (const e of await fetchOverpass(QUERIES.areas)) areas.set(e.id, pick(e));
  const extra = (await fetchOverpass(QUERIES.extra)).map(pick);
  fs.writeFileSync(CACHE, JSON.stringify({ fetchedAt: new Date().toISOString().slice(0, 10), streets, areas: [...areas.values()], extra }));
  console.log(`кеш: ${streets.length} улични пътя, ${areas.size} площни обекта -> ${CACHE}`);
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
  const pts = [], ways = new Set();
  for (let i = 0; i < n; i++) {
    const start = corners[(i - 1 + n) % n].b, end = corners[i].a;
    const { keys, ways: w } = graphs[i].path(start, end);
    w.forEach((x) => x !== null && ways.add(x));
    for (const k of keys) pts.push(graphs[i].nodes.get(k));
  }
  return { pts, ways };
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
    cycle: ['Фердинандова', 'Уилям Гладстон', 'Иван Вазов', 'Александровска'], approximation: '' },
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
    s += `<polygon points="${r.ring.map(P).join(' ')}" fill="${col}" fill-opacity="0.25" stroke="${col}" stroke-width="2"/>`;
    const c = r.ring.reduce((a, p) => [a[0] + p[0] / r.ring.length, a[1] + p[1] / r.ring.length], [0, 0]);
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

const toPoly = (r) => [r.map(([x, y]) => [x, y])]; // Polygon: [външен пръстен]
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
    let rg, ways;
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
      const mp = corridor(keys.map((k) => g.nodes.get(k)), z.corridor.half);
      rg = largest(mp);
    } else {
      const items = z.cycle.map((c) => (typeof c === 'string' ? { s: c } : c));
      const gs = items.map((c) => get(c.s));
      const { corners } = solveCycle(gs, items.map((c) => c.gap));
      const built = buildRing(gs, corners);
      ways = built.ways;
      rg = ring(built.pts);
    }
    // 2) присъединяване на паркинги (OSM полигони)
    let poly = toPoly(rg);
    for (const id of z.parkings ?? []) {
      const ap = areaPoly(id);
      const u = pc.union(poly, ap);
      if (u.length === 1) { poly = u[0]; ways.add(id); }
      else console.warn(`${z.key}: паркинг ${id} не се допира до контура — пропуснат`);
    }
    results.push({ z, poly, ways });
  }

  // 3) без припокриване: всяка следваща зона губи общата си част с предишните
  const placed = [];
  for (const r of results) {
    let mp = [r.poly];
    if (placed.length) mp = pc.difference(mp[0], ...placed);
    const sorted = [...mp].sort((x, y) => mpArea(y) - mpArea(x));
    if (sorted[1] && mpArea(sorted[1]) > 500) console.warn(`${r.z.key}: отпадна парче ${mpArea(sorted[1]).toFixed(0)} м² след отрязване`);
    r.xy = orient(sorted[0][0]);
    placed.push(sorted[0]);
  }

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
        // повторена точка; или връщане назад с практически нулева площ (|cross| ≤ 1e-11 °² ≈ 0,1 м²)
        if (same(a, b) || same(b, c) || same(a, c) || (Math.abs(cross) <= 1e-11 && dot < 0)) {
          pts.splice(i, 1);
          changed = true;
          i--;
        }
      }
    }
    return [...pts, pts[0]];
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

  const inAny = (p, except) => results.some((r) => r !== except && pointInRing(p, r.rxy));
  // 5) sampleInside — най-вътрешната точка (мрежа 4 м), извън всички други зони
  for (const r of results) {
    const xs = r.rxy.map((p) => p[0]), ys = r.rxy.map((p) => p[1]);
    let best = null;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 4) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 4) {
        if (!pointInRing([x, y], r.rxy) || inAny([x, y], r)) continue;
        const d = distToRing([x, y], r.rxy);
        if (!best || d > best.d) best = { d, p: [x, y] };
      }
    }
    r.sample = best;
  }

  // 6) demoPoint: в синя зона, ≥ 25 м от ръбовете, най-близо до Александровска
  const alek = get('Александровска');
  const alekDist = (p) => Math.min(...alek.edges.map((e) => pointSegDist(p, alek.nodes.get(e.a), alek.nodes.get(e.b)).d));
  let demo = null;
  for (const r of results.filter((x) => x.z.color === 'blue')) {
    const xs = r.rxy.map((p) => p[0]), ys = r.rxy.map((p) => p[1]);
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 5) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 5) {
        if (!pointInRing([x, y], r.rxy) || inAny([x, y], r) || distToRing([x, y], r.rxy) < 25) continue;
        const d = alekDist([x, y]);
        if (!demo || d < demo.d) demo = { d, p: [x, y], zone: r.z.key };
      }
    }
  }

  const svgIdx = process.argv.indexOf('--svg');
  if (svgIdx > 0) fs.writeFileSync(process.argv[svgIdx + 1], previewSvg(cache, results.map((r) => ({ ...r, ring: r.rxy })), ...(process.argv.includes('--view') ? [process.argv[process.argv.indexOf('--view') + 1].split(',').map(Number), Number(process.argv[process.argv.indexOf('--view') + 2])] : [])));

  const zones = results.map((r) => {
    const z = r.z;
    const [district, districtEn] = META[z.key];
    const word = z.color === 'blue' ? ['Синя', 'Blue'] : ['Зелена', 'Green'];
    if (!r.sample) throw new Error(`${z.key}: няма вътрешна точка`);
    const [lng, lat] = toLL(r.sample.p);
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
      sourceUrl: z.color === 'blue' ? BLUE_URL : GREEN_URL,
      approximation: APPROX[z.key],
      ring: r.ring,
      sampleInside: [r6(lng), r6(lat)],
      osmWayIds: [...r.ways].sort((a, b) => a - b),
    };
  });
  const [dl, dla] = toLL(demo.p);
  const json = {
    generatedAt: GENERATED_AT,
    geometrySource: 'OpenStreetMap contributors (ODbL), via Overpass; approximated along the official boundary streets',
    officialSource: { blue: BLUE_URL, green: GREEN_URL, officialAsOf: '2024-05-07', verifiedAt: '2026-12-01' },
    demoPoint: [r6(dl), r6(dla)],
    zones,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(json, null, 1) + '\n');

  for (const r of results) {
    const per = r.rxy.reduce((s, p, i) => (i ? s + dist(p, r.rxy[i - 1]) : 0), 0);
    console.log(r.z.key.padEnd(15), 'area', Math.abs(signedArea(r.rxy)).toFixed(0).padStart(7), 'm²  perim', per.toFixed(0).padStart(5), 'm  pts', String(r.ring.length).padStart(3), ' sample-dist', r.sample.d.toFixed(0), 'm');
  }
  console.log('demoPoint', json.demoPoint, 'in', demo.zone, `(edge≥25 m, ${demo.d.toFixed(0)} m от Александровска)`);
}

if (process.argv.includes('--fetch')) await doFetch();
else main();
