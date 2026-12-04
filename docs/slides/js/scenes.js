/* ParkIt slides: what each slide does. engine.js calls, for each slide in DEFS:
   prep()  before the transition in: draws first frames, starts loops, and may return a PAUSED timeline,
           the slide's entrance, which the engine plays once the transition ends (a key press finishes it);
   enter() after the transition, for motion that should start only once the slide is in view;
   steps   [{ do, undo }], so going back reverses a step exactly;  leave() when the slide goes.
   REDUCE, dur, startLoop and stopLoop come from engine.js; they are only used once the deck has started. */
'use strict';

/* ---------- Shared motion ---------- */

/** Puts a slide's entrance animations in one paused timeline, all starting together. null when nothing moves. */
function entrance(...parts) {
  const tl = gsap.timeline({ paused: true });
  parts.forEach((p) => { if (p) tl.add(p, 0); });
  return tl.duration() > 0 ? tl : null;
}

/** Brings a group in one by one (cards, city tiles). Reduced motion: shown at once. */
function stagger(selector) {
  if (REDUCE) { gsap.set(selector, { opacity: 1, y: 0 }); return null; }
  return gsap.fromTo(selector, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: dur(0.4), stagger: dur(0.14), ease: 'power2.out' });
}

/** Two rings that keep leaving the logo, like a GPS ping. Ambient: real time, never blocks a key. */
function pinWaves(selector) {
  if (REDUCE) return;
  gsap.fromTo(`${selector} .pin-wave`, { scale: 1, opacity: 0.55 },
    { scale: 1.4, opacity: 0, duration: 2.2, ease: 'power1.out', repeat: -1, stagger: 1.1 });
}

/** Euro cents → "1,02 €" (Bulgarian decimal comma, as the app shows prices). */
const euro = (cents) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/* ---------- Standby and title: the opening map ---------- */

/** The real strips breathing slowly and the demo point pinging; (cx, cy) is where the demo point sits. */
function openingMap(id, cx, cy) {
  const ctx = DeckMap.prepCanvas(id, 1280, 720);
  const view = DeckMap.makeView(cx, cy, 0.62);
  return (t) => {
    DeckMap.drawStrips(ctx, view, 1280, 720, { alpha: (i) => 0.2 + 0.08 * Math.sin(t * 1.2 + i * 0.7) });
    DeckMap.drawDot(ctx, view.x(0), view.y(0), DeckMap.ACCENT, (t * 0.6) % 1);
  };
}

/**
 * The logo arrives as in the app's splash screen (src/app/splash.css): it scales in, the pin drops and bounces,
 * its shadow grows and the letter P is drawn in one stroke (pathLength = 1, so a dash offset of 1 hides it).
 * fromTo applies the start values at once, so the logo is hidden during the transition, before it plays.
 */
function titleLogo() {
  if (REDUCE) return null;
  return gsap.timeline()
    .fromTo('.logo-anim', { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: dur(0.5), ease: 'power3.out' }, 0)
    .fromTo('#logo-pin', { y: -90, opacity: 0 }, { y: 0, opacity: 1, duration: dur(0.6), ease: 'back.out(2.2)' }, dur(0.1))
    .fromTo('#logo-shadow', { scaleX: 0.3, opacity: 0, transformOrigin: '50% 50%' }, { scaleX: 1, opacity: 0.35, duration: dur(0.6) }, dur(0.1))
    .fromTo('#logo-p', { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: dur(0.45), ease: 'power1.out' }, dur(0.4))
    .fromTo('.title-big', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: dur(0.4) }, dur(0.35));
}

/* ---------- How it works 1/2: the dot walks, the app's lookup answers ---------- */

/** Walking speed (m/s) and the stop at each corner (s): slow enough to read the metres on the card. */
const WALK_SPEED = 16, WALK_PAUSE = 1.2;
const BAD = '#b42318';

/**
 * The dot walks MAP_DATA.route: along ул. „Стефан Караджа“ (a strip of Blue 4), into a courtyard 43 m from any
 * strip, and back. Each frame runs the app's findZoneNear and the status card says the answer.
 */
function zoneScene() {
  const W = 592, H = 544;
  const ctx = DeckMap.prepCanvas('map-zone', W, H);
  const view = DeckMap.makeView(256, 171, 1.6);
  const walk = DeckMap.makeWalker(DeckMap.MAP.route, WALK_SPEED, WALK_PAUSE);
  const tag = document.getElementById('zone-tag'), name = document.getElementById('zone-name');
  const rule = document.getElementById('zone-rule');
  let last = '';
  return (t) => {
    const p = walk(t);
    const hit = DeckMap.findZoneNear(p);
    DeckMap.drawStrips(ctx, view, W, H, { band: DeckMap.TOL });
    DeckMap.drawDot(ctx, view.x(p[0]), view.y(p[1]), hit.zone ? DeckMap.ACCENT : BAD);
    const s = statusOf(hit);
    if (s.name + s.rule === last) return;   // touch the DOM only when the words change
    last = s.name + s.rule;
    tag.style.background = s.color; name.textContent = s.name; rule.textContent = s.rule;
  };
}

/** The status card's words for one lookup result: inside, near the edge (up to 30 m), or too far. */
function statusOf({ zone, inside, d }) {
  const metres = Math.round(d);
  if (!zone) return { color: BAD, name: 'Извън платена зона', rule: `${metres} м до най-близката зона: повече от 30 м` };
  const rule = inside ? `Вътре в зоната · ${euro(zone.price)}/ч` : `${metres} м извън ръба: до 30 м, зоната пак се намира`;
  return { color: zone.color === 'blue' ? '#1d4ed8' : '#15803d', name: zone.name, rule };
}

/* ---------- How it works 2/2: the phone (park → pay → timer → extend) ---------- */

const PHONE = { paidSeconds: 3600, start: 0 };
/** The ring's circumference for r = 52 (2πr). */
const RING_C = 326.7;
/** "14:35", the same formatter as formatTime in src/lib/time.ts. */
const CLOCK = new Intl.DateTimeFormat('bg-BG', { timeZone: 'Europe/Sofia', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });

/** The countdown keeps real time, like the app's ActiveTimer (src/components/session/ActiveTimer.tsx). */
function drawTimer() {
  const ring = document.getElementById('ring'), label = document.getElementById('ring-time');
  return () => {
    const left = Math.max(0, PHONE.paidSeconds - (Date.now() - PHONE.start) / 1000);
    const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = Math.floor(left % 60);
    label.textContent = `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    ring.setAttribute('stroke-dashoffset', String(RING_C * (1 - left / PHONE.paidSeconds)));
  };
}

/** Fades one phone screen in or out (set at once under reduced motion). */
function showScreen(sel, on) {
  const to = { opacity: on ? 1 : 0, y: on ? 0 : 10 };
  return REDUCE ? gsap.set(sel, to) : gsap.to(sel, { ...to, duration: dur(0.3), ease: 'power2.out' });
}

/** A short tap on a phone button: it dips and comes back, so the audience sees what was pressed. */
function press(sel) {
  const tl = gsap.timeline();
  if (!REDUCE) tl.to(sel, { scale: 0.92, duration: dur(0.12), ease: 'power2.out' }).to(sel, { scale: 1, duration: dur(0.2) });
  return tl;
}

/** Puts the phone back on its first screen and paints the mini map (the real strips, with the demo point). */
function payPrep() {
  gsap.set('#ph1', { opacity: 1, y: 0 });
  gsap.set(['#ph2', '#ph3'], { opacity: 0 });
  const ctx = DeckMap.prepCanvas('map-mini', 260, 296);
  const view = DeckMap.makeView(130, 148, 1.15);
  DeckMap.drawStrips(ctx, view, 260, 296);
  DeckMap.drawDot(ctx, view.x(0), view.y(0), DeckMap.ACCENT);
}

/** "Платено до …" or "Удължено до …" under the ring. */
function setPaidLine(extended) {
  const until = CLOCK.format(new Date(PHONE.start + PHONE.paidSeconds * 1000));
  document.getElementById('paid-until').textContent = `${extended ? 'Удължено' : 'Платено'} до ${until}`;
}

const PAY_STEPS = [
  { // 1 · "Паркирай тук"
    do: () => gsap.timeline().add(press('#btn-park')).add(showScreen('#ph1', false)).add(showScreen('#ph2', true)),
    undo: () => gsap.timeline().add(showScreen('#ph2', false)).add(showScreen('#ph1', true)),
  },
  { // 2 · "1 ч", then "Плати 1,02 €": the timer starts from the real clock.
    do: () => {
      PHONE.paidSeconds = 3600; PHONE.start = Date.now(); setPaidLine(false);
      startLoop(drawTimer());
      return gsap.timeline().add(press('#opt-1h')).add(press('#btn-pay')).add(showScreen('#ph2', false)).add(showScreen('#ph3', true));
    },
    undo: () => { stopLoop(); return gsap.timeline().add(showScreen('#ph3', false)).add(showScreen('#ph2', true)); },
  },
  { // 3 · "Удължи с 30 мин · 0,51 €" (Sofia's step is 30 minutes).
    do: () => { PHONE.paidSeconds += 1800; setPaidLine(true); return press('#btn-extend'); },
    undo: () => { PHONE.paidSeconds -= 1800; setPaidLine(false); return null; },
  },
];

/* ---------- Data: the strips are built in four phases ---------- */

const BUILD_CAPTIONS = [
  '1 · Границата от отворените данни на София',
  '2 · Улиците в нея, от OpenStreetMap',
  '3 · Ивица от 11 м от двете страни на всяка улица',
  '4 · Синя зона – Подзона 4, както в приложението',
];

/** Draws the empty frame now and returns the build (about 8 s). Reduced motion: the final picture. */
function buildScene() {
  const W = 592, H = 544;
  const ctx = DeckMap.prepCanvas('map-build', W, H);
  const view = DeckMap.fitOutline(W, H, 24, 70);
  const k = { outline: 0, streets: 0, grow: 0, real: 0 };
  const caption = document.getElementById('build-caption');
  const draw = () => DeckMap.drawBuild(ctx, view, W, H, k);
  const say = (i) => () => { caption.textContent = BUILD_CAPTIONS[i]; };
  if (REDUCE) { Object.assign(k, { outline: 1, streets: 1, grow: 1, real: 1 }); draw(); say(3)(); return null; }
  say(0)(); draw();
  return gsap.timeline({ onUpdate: draw })
    .to(k, { outline: 1, duration: dur(0.8) })
    .call(say(1), null, `+=${dur(0.5)}`).to(k, { streets: 1, duration: dur(0.8) })
    .call(say(2), null, `+=${dur(0.5)}`).to(k, { grow: 1, duration: dur(1.2), ease: 'power2.out' })
    .call(say(3), null, `+=${dur(0.6)}`).to(k, { real: 1, duration: dur(0.9) });
}

/* ---------- Tech: the test counts count up once ---------- */

/** Counts each .count from 0 to its data-to value; shows 0 until the entrance plays. */
function countUp() {
  const els = [...document.querySelectorAll('[data-id="tech"] .count')];
  if (REDUCE) { els.forEach((el) => { el.textContent = el.dataset.to; }); return null; }
  const tl = gsap.timeline();
  els.forEach((el) => {
    const o = { n: 0 };
    el.textContent = '0';
    tl.to(o, { n: Number(el.dataset.to), duration: dur(1), ease: 'power2.out', onUpdate: () => { el.textContent = String(Math.round(o.n)); } }, 0);
  });
  return tl;
}

/* ---------- The slide table ---------- */

const DEFS = {
  standby: { prep: () => startLoop(openingMap('map-standby', 640, 390), { ambient: true }) },
  title: { prep: () => { startLoop(openingMap('map-title', 930, 380), { ambient: true }); return entrance(titleLogo()); } },
  team: { prep: () => entrance(stagger('[data-id="team"] .card')) },
  problem: { prep: () => entrance(stagger('[data-id="problem"] .city')) },
  zone: { prep: () => startLoop(zoneScene(), { ambient: true }) },
  pay: { prep: payPrep, steps: PAY_STEPS },
  demo: { prep: () => pinWaves('#demo-pin') },
  data: { prep: () => entrance(stagger('[data-id="data"] .stat'), buildScene()) },
  tech: { prep: () => entrance(stagger('[data-id="tech"] .col'), countUp()) },
  end: { prep: () => { pinWaves('#end-pin'); return entrance(stagger('[data-id="end"] .next-row .chip')); } },
  hood: { enter: startRace, leave: stopRace },
};
