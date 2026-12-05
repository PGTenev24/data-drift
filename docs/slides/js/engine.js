/* ParkIt slides: the deck engine. Fits the stage to the screen, runs one draw loop, plays themed transitions
   and handles keys, clicks and #sN links. What each slide does lives in scenes.js (DEFS). */
'use strict';

/* ---------- Settings shared with scenes.js and race.js ---------- */

/** Scales every finite animation: at 1.0 a talk feels rushed. Ambient loops and clocks keep real time. */
const SLOW = 1.5;
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const dur = (s) => (REDUCE ? 0 : s * SLOW);
/** Where the GPS "ping" starts on each slide that enters with one: the dot, the map window, the logo pin. */
const PING_AT = { title: [640, 390], zone: [916, 360], demo: [970, 360] };
/** The transition into each slide, picked per pair: the GPS ping, the timer's clock sweep, or a calm pan. */
const TRANSITION = { title: 'ping', team: 'pan', problem: 'pan', zone: 'ping', pay: 'sweep', hood: 'pan', phone: 'pan', data: 'pan',
  tech: 'pan', demo: 'ping', end: 'sweep' };

const stage = document.getElementById('stage');
const slides = [...document.querySelectorAll('.slide')];
const ORDER = slides.map((s) => s.dataset.id);
const def = (i) => DEFS[ORDER[i]] || {};
/** index: the slide shown; step: how many of its steps are done; busy: the finite animation a key press finishes. */
let index = 0, step = 0, busy = null, loop = null;

/** Fits the 1280×720 stage into the window, letterboxed. */
function fit() { stage.style.setProperty('--s', Math.min(innerWidth / 1280, innerHeight / 720)); }
addEventListener('resize', fit);
fit();

/* ---------- The draw loop ---------- */

/**
 * One requestAnimationFrame loop for the visible slide; draw(t) gets seconds since the start. The first frame
 * is drawn at once, so a slide is complete while it transitions in. An ambient loop is decoration: with
 * reduced motion it stays on that first frame. A clock (the phone's timer) keeps running.
 */
function startLoop(draw, { ambient = false } = {}) {
  stopLoop();
  draw(0);
  if (REDUCE && ambient) return;
  const t0 = performance.now();
  const tick = (now) => { draw((now - t0) / 1000); loop = requestAnimationFrame(tick); };
  loop = requestAnimationFrame(tick);
}

/** Stops the loop; the canvas keeps its last frame. */
function stopLoop() { if (loop) cancelAnimationFrame(loop); loop = null; }

/* ---------- Slide lifecycle ---------- */

/** Leaving a slide: stop its loop, run its cleanup and kill the tweens on its elements (ambient waves too). */
function leaveSlide(i) {
  stopLoop();
  if (def(i).leave) def(i).leave();
  gsap.killTweensOf(slides[i].querySelectorAll('*'));
}

/** Before a slide transitions in: back to its first step, first frame drawn. Returns its paused entrance. */
function prepSlide(i) {
  step = 0;
  return def(i).prep ? def(i).prep() || null : null;
}

/** Once a slide is in: play its entrance (a key press finishes it) and start what waits for the slide. */
function enterSlide(i, intro) {
  if (intro) busy = intro.play();
  if (def(i).enter) def(i).enter();
}

/* ---------- Themed transitions ---------- */

/**
 * Shows slide `to` over slide `from`. ping: a circle grows from the GPS dot (clip-path) with a ring ahead of it;
 * sweep: a clock hand uncovers the slide (conic-gradient mask), like the phone's timer ring; pan: the slides slide
 * sideways (dir 1 forward, -1 back). done() runs when it ends. Reduced motion: an instant cut.
 */
function transition(from, to, kind, dir, done) {
  const a = slides[from], b = slides[to];
  b.classList.add('on');
  const finish = () => { a.classList.remove('on'); gsap.set([a, b], { clearProps: 'all' }); done(); };
  if (REDUCE) { finish(); return null; }
  const tl = gsap.timeline({ onComplete: finish });
  gsap.set(b, { zIndex: 2 });
  if (kind === 'ping') {
    const [x, y] = PING_AT[ORDER[to]] || [640, 360];
    gsap.set(b, { clipPath: `circle(0px at ${x}px ${y}px)` });
    const ring = document.createElement('div');
    ring.className = 'ping-ring';
    ring.style.left = `${x}px`; ring.style.top = `${y}px`;
    stage.appendChild(ring);
    // Grow the ring's box, not its scale, so the 6px border stays a thin line instead of a thick band.
    tl.to(ring, { width: 2000, height: 2000, marginLeft: -1000, marginTop: -1000, opacity: 0, duration: dur(0.8), ease: 'power2.out',
      onComplete: () => ring.remove() }, 0)
      .to(b, { clipPath: `circle(1500px at ${x}px ${y}px)`, duration: dur(0.9), ease: 'power2.in' }, 0.05);
  } else if (kind === 'sweep') {
    const o = { a: 0 };
    const paint = () => {
      const m = `conic-gradient(from 0deg at 640px 360px, #000 ${o.a}deg, transparent ${o.a}deg)`;
      b.style.webkitMaskImage = m; b.style.maskImage = m;
    };
    paint();   // masked before the next paint, so the new slide never flashes in whole
    tl.to(o, { a: 360, duration: dur(0.9), ease: 'power1.inOut', onUpdate: paint });
  } else {
    gsap.set(b, { x: 1280 * dir, boxShadow: '-24px 0 40px rgba(15,23,42,.18)' });
    tl.to(a, { x: -380 * dir, duration: dur(0.7), ease: 'power3.inOut' }, 0)
      .to(b, { x: 0, duration: dur(0.7), ease: 'power3.inOut' }, 0);
  }
  return tl;
}

/* ---------- Navigation ---------- */

/** One dash per slide in the bottom-right corner, filled up to the current slide. */
const progress = document.getElementById('progress');
ORDER.forEach(() => progress.appendChild(document.createElement('i')));
function markProgress() {
  [...progress.children].forEach((d, i) => d.classList.toggle('on', i <= index));
  history.replaceState(null, '', `#s${index}`);
}

/**
 * A press during an animation finishes it first, so the state never tears. Finishing a transition starts the
 * slide's entrance (its onComplete runs), so the loop finishes that too: one press, everything settled.
 */
function finishBusy() {
  let finished = false;
  while (busy) {
    const b = busy;
    busy = null;
    if (b.progress() < 1) { b.progress(1); finished = true; }
  }
  return finished;
}

/** Goes to slide `to`; going back always pans the other way. */
function go(to, back = false) {
  if (to < 0 || to >= slides.length || to === index) return;
  finishBusy();
  const from = index;
  leaveSlide(from);
  index = to;
  const intro = prepSlide(to);
  const kind = back ? 'pan' : TRANSITION[ORDER[to]] || 'pan';
  // With reduced motion the cut is instant and done() has already run (and may have set busy), so keep that.
  const tl = transition(from, to, kind, back ? -1 : 1, () => { busy = null; enterSlide(to, intro); });
  if (tl) busy = tl;
  markProgress();
}

/** Next: finish what is moving, else the slide's next step, else the next slide. */
function next() {
  if (finishBusy()) return;
  const steps = def(index).steps || [];
  if (step < steps.length) { busy = steps[step++].do(); return; }
  go(index + 1);
}

/** Back: finish what is moving, else undo the last step, else the previous slide. */
function prev() {
  if (finishBusy()) return;
  if (step > 0) { busy = def(index).steps[--step].undo(); return; }
  go(index - 1, true);
}

/** Fullscreen on F. The browser may refuse (inside a frame, for one), so a refusal is ignored. */
function toggleFullscreen() {
  const req = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  if (req) req.catch(() => {});
}

/* Keys: → / Space / PageDown next, ← / PageUp back, Home / End, F fullscreen. A held key does not repeat,
   so a stuck clicker cannot skip slides. */
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (['ArrowRight', ' ', 'PageDown'].includes(e.key)) { e.preventDefault(); next(); }
  else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); prev(); }
  else if (e.key === 'Home') go(0, true);
  else if (e.key === 'End') go(slides.length - 1);
  else if (e.key === 'f' || e.key === 'F') toggleFullscreen();
});
stage.addEventListener('click', next);

/** #s5 in the address bar (or a link) jumps straight to that slide; anything else means slide 0. */
function slideFromHash() {
  const m = /^#s(\d+)$/.exec(location.hash);
  return m ? Math.min(Number(m[1]), slides.length - 1) : 0;
}
addEventListener('hashchange', () => { const to = slideFromHash(); if (to !== index) go(to, to < index); });

/* ---------- Start ---------- */

/* Wait for the fonts and the logo (a missing logo must not stop the talk), then fade in on the slide in the hash. */
const icon = new Image();
icon.src = 'assets/icon.svg';
Promise.all([document.fonts.ready, icon.decode().catch(() => null)]).then(() => {
  index = slideFromHash();
  slides[index].classList.add('on');
  const intro = prepSlide(index);
  markProgress();
  enterSlide(index, intro);
  stage.classList.add('ready');
});
