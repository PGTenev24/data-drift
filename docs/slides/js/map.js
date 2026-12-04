/* Паркни slides: the map. Draws the real Sofia zone strips from assets/map-data.js (made by
   .docs-build/deck-map-data.mjs) and mirrors the app's zone lookup (src/lib/geo.ts). Drawing and maths only;
   when things move is decided in scenes.js. Coordinates are metres from the demo point: x east, y south. */
'use strict';

const DeckMap = (() => {
  const MAP = window.MAP_DATA;
  /** Canvas backing store at 2×: the stage is scaled up on 1920×1080 projectors, so this keeps edges sharp. */
  const RES = 2;
  /** Zone colours as rgb triplets, the same as ZONE_COLORS in src/lib/constants.ts. */
  const ZONE_RGB = { blue: '29,78,216', green: '21,128,61' };
  const GROUND = '#e8edf3';
  const ACCENT = '#1749c9';
  /** GPS tolerance in metres (GPS_TOLERANCE_METERS = 30 in src/lib/constants.ts). */
  const TOL = MAP.toleranceM;
  /** The zone the demo point is in; the "data" slide rebuilds it. */
  const ZONE4 = MAP.zones.find((z) => z.name === 'Синя зона – Подзона 4');

  /** Sizes a canvas for its CSS box at RES× and returns a 2D context that draws in CSS pixels. */
  function prepCanvas(id, w, h) {
    const canvas = document.getElementById(id);
    canvas.width = w * RES;
    canvas.height = h * RES;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(RES, 0, 0, RES, 0, 0);
    return ctx;
  }

  /** A view turns metres into CSS pixels: the demo point lands on (cx, cy), and s is pixels per metre. */
  const makeView = (cx, cy, s) => ({ s, x: (m) => cx + m * s, y: (m) => cy + m * s });

  /** Adds every ring of one polygon (outer ring and holes) to the current path. */
  function tracePolygon(ctx, v, rings) {
    for (const r of rings) {
      ctx.moveTo(v.x(r[0][0]), v.y(r[0][1]));
      for (let i = 1; i < r.length; i++) ctx.lineTo(v.x(r[i][0]), v.y(r[i][1]));
      ctx.closePath();
    }
  }

  /** Starts a new path with all pieces of one zone. */
  function traceZone(ctx, v, zone) {
    ctx.beginPath();
    for (const poly of zone.polys) tracePolygon(ctx, v, poly);
  }

  /**
   * Paints the ground and the strips. alpha(i) is the fill opacity of zone i, so a slide can make zones breathe.
   * band > 0 also paints the GPS tolerance band of that many metres around every edge, outside the strips:
   * a stroke 2 × band wide is centred on each edge, then the strips are repainted with the ground, which leaves
   * only the outer half. Round joins give the rounded corners of a true buffer. Courtyards keep their band too.
   */
  function drawStrips(ctx, v, w, h, { alpha = () => 0.26, band = 0 } = {}) {
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, w, h);
    if (band) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2 * band * v.s;
      ctx.strokeStyle = 'rgba(23,73,201,.13)';
      for (const z of MAP.zones) { traceZone(ctx, v, z); ctx.stroke(); }
      ctx.fillStyle = GROUND;
      for (const z of MAP.zones) { traceZone(ctx, v, z); ctx.fill('evenodd'); }
    }
    MAP.zones.forEach((z, i) => {
      traceZone(ctx, v, z);
      ctx.fillStyle = `rgba(${ZONE_RGB[z.color]},${alpha(i)})`;
      ctx.fill('evenodd');
      ctx.strokeStyle = `rgba(${ZONE_RGB[z.color]},.8)`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });
  }

  /** The phone's position: a dot with a white ring, and an optional fading "ping" ring (pulse 0..1). */
  function drawDot(ctx, x, y, color, pulse = null) {
    if (pulse !== null) {
      ctx.globalAlpha = 1 - pulse;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 12 + pulse * 26, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
  }

  /** Even-odd ray casting over every ring of one polygon, as pointInGeometry in src/lib/geo.ts. */
  function inPolygon([x, y], rings) {
    let hit = false;
    for (const r of rings) {
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i], [xj, yj] = r[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
      }
    }
    return hit;
  }

  /** Distance from a point to the nearest edge of a polygon, in metres (distanceToEdgeMeters in src/lib/geo.ts). */
  function edgeDistance([x, y], rings) {
    let best = Infinity;
    for (const r of rings) {
      for (let i = 1; i < r.length; i++) {
        const [ax, ay] = r[i - 1], [bx, by] = r[i];
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
        best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y));
      }
    }
    return best;
  }

  /**
   * findZoneNear from src/lib/geo.ts: an exact hit wins; otherwise the nearest zone whose edge is at most TOL
   * metres away; otherwise none. Also returns how far the nearest zone is, so the slide can say it.
   */
  function findZoneNear(p) {
    for (const z of MAP.zones) if (z.polys.some((poly) => inPolygon(p, poly))) return { zone: z, inside: true, d: 0 };
    let best = null, bestD = Infinity;
    for (const z of MAP.zones) {
      for (const poly of z.polys) {
        const d = edgeDistance(p, poly);
        if (d < bestD) { bestD = d; best = z; }
      }
    }
    return { zone: bestD <= TOL ? best : null, inside: false, d: bestD };
  }

  /** A point moving along a polyline at `speed` m/s that waits `pause` seconds at each corner; loops forever. */
  function makeWalker(route, speed, pause) {
    const legs = [];
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      legs.push({ a, b, dur: Math.hypot(b[0] - a[0], b[1] - a[1]) / speed });
    }
    const total = legs.reduce((s, l) => s + l.dur + pause, 0);
    return (t) => {
      let u = t % total;
      for (const { a, b, dur } of legs) {
        if (u <= dur) return [a[0] + ((b[0] - a[0]) * u) / dur, a[1] + ((b[1] - a[1]) * u) / dur];
        u -= dur;
        if (u <= pause) return b;
        u -= pause;
      }
      return route[0];
    };
  }

  /** A view that fits the official outline of Subzone 4 into a w × h box, leaving `bottom` px for the caption. */
  function fitOutline(w, h, margin, bottom) {
    const xs = MAP.outline4.map((p) => p[0]), ys = MAP.outline4.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const s = Math.min((w - 2 * margin) / (maxX - minX), (h - 2 * margin - bottom) / (maxY - minY));
    const cx = w / 2 - ((minX + maxX) / 2) * s, cy = (h - bottom) / 2 - ((minY + maxY) / 2) * s;
    return makeView(cx, cy, s);
  }

  /**
   * The strip generator's method (.docs-build/sofia-strips.mjs) in four phases; k holds each phase's progress 0..1:
   * outline — the official outline (Sofia open data), dashed; streets — the OpenStreetMap streets inside it;
   * grow — an 11 m strip on each side of every street; real — the strips the app really draws for Subzone 4.
   */
  function drawBuild(ctx, v, w, h, k) {
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, w, h);
    const outline = () => { ctx.beginPath(); tracePolygon(ctx, v, [MAP.outline4]); };
    ctx.save();
    outline(); ctx.clip();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const line of MAP.streets4) {
      ctx.beginPath();
      line.forEach(([x, y], i) => (i ? ctx.lineTo(v.x(x), v.y(y)) : ctx.moveTo(v.x(x), v.y(y))));
      if (k.grow > 0) {
        ctx.strokeStyle = `rgba(29,78,216,${0.32 * (1 - k.real)})`;
        ctx.lineWidth = 22 * v.s * k.grow;
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(15,23,42,${0.55 * k.streets * (1 - k.real)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
    if (k.real > 0) {
      traceZone(ctx, v, ZONE4);
      ctx.fillStyle = `rgba(29,78,216,${0.3 * k.real})`; ctx.fill('evenodd');
      ctx.strokeStyle = `rgba(29,78,216,${0.85 * k.real})`; ctx.lineWidth = 1.4; ctx.stroke();
    }
    outline();
    ctx.setLineDash([10, 7]);
    ctx.strokeStyle = `rgba(15,23,42,${k.outline * (1 - 0.6 * k.real)})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  return { MAP, ACCENT, TOL, ZONE4, prepCanvas, makeView, drawStrips, drawDot, findZoneNear, makeWalker, fitOutline, drawBuild };
})();
