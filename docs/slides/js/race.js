/* ParkIt slides: the race on the "under the hood" slide (right after the payment flow). It mirrors activatePayment in src/server/services/sessions.ts:
   two confirmations of one payment arrive (the Stripe webhook and the return from the payment page). The update
   runs only "where status is still PENDING", so the first one changes 1 row and the parking becomes active; the
   second changes 0 rows and adds nothing. Tokens slide under the boxes: both reach "Потвърждение", the first turns
   green and moves on to "Активно", the second turns grey and stops. */
'use strict';

/** Token colours: waiting (the accent highlight), went through (success), stopped (grey). */
const TOKEN = { wait: '#7cb0ff', ok: '#157f3b', stopped: '#cbd5e1', ink: '#0f172a', muted: '#475569' };
/** The two log lines: [bold lead, rest of the line]. */
const RACE_LINES = [
  ['Първото потвърждение:', ' записът мина (1 ред), паркирането става активно.'],
  ['Второто:', ' плащането вече не чака (0 реда), нищо не се добавя.'],
];
let raceTl = null;

/** Adds one log line under the boxes, built from DOM nodes (no HTML strings). */
function logLine(log, [lead, rest]) {
  const line = document.createElement('div');
  const b = document.createElement('b');
  b.textContent = lead;
  line.append(b, rest);
  log.append(line);
}

/** Starts the race and repeats it while the slide is shown. Reduced motion: the end of the race, at once. */
function startRace() {
  const log = document.getElementById('race-log');
  const tokA = document.getElementById('tokA'), tokB = document.getElementById('tokB');
  const [, waitBox, confirmBox, activeBox] = document.querySelectorAll('[data-id="hood"] .box');
  // x that centres a token under a box (layout values, so the stage's scale does not matter).
  const under = (tok, box) => box.offsetLeft + box.offsetWidth / 2 - tok.offsetWidth / 2;
  stopRace();
  // A timeline made only of zero-length tweens does not reliably render, so the end state is set directly.
  if (REDUCE) {
    gsap.set(tokA, { x: under(tokA, activeBox), backgroundColor: TOKEN.ok, color: '#fff', opacity: 1 });
    gsap.set(tokB, { x: under(tokB, confirmBox), backgroundColor: TOKEN.stopped, color: TOKEN.muted, opacity: 1 });
    RACE_LINES.forEach((l) => logLine(log, l));
    return;
  }
  raceTl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 })
    .call(() => log.replaceChildren())
    .set(tokA, { x: under(tokA, waitBox), backgroundColor: TOKEN.wait, color: TOKEN.ink, opacity: 0 })
    .set(tokB, { x: under(tokB, waitBox), backgroundColor: TOKEN.wait, color: TOKEN.ink, opacity: 0 })
    .to([tokA, tokB], { opacity: 1, duration: dur(0.3) })
    .addLabel('go')
    .to(tokA, { x: under(tokA, confirmBox), duration: dur(0.8), ease: 'power2.inOut' }, 'go')
    .to(tokB, { x: under(tokB, confirmBox), duration: dur(1.1), ease: 'power2.inOut' }, `go+=${dur(0.15)}`)
    .to(tokA, { backgroundColor: TOKEN.ok, color: '#fff', duration: dur(0.2) }, `go+=${dur(0.8)}`)
    .call(() => logLine(log, RACE_LINES[0]), null, `go+=${dur(0.8)}`)
    .to(tokA, { x: under(tokA, activeBox), duration: dur(0.6), ease: 'power2.inOut' }, `go+=${dur(1.05)}`)
    .to(tokB, { backgroundColor: TOKEN.stopped, color: TOKEN.muted, duration: dur(0.2) }, `go+=${dur(1.25)}`)
    .call(() => logLine(log, RACE_LINES[1]), null, `go+=${dur(1.25)}`)
    .to([tokA, tokB], { opacity: 0, duration: dur(0.4) }, `+=${dur(1.6)}`);   // fade out, then run again
}

/** Stops the race and clears the tokens and the log, so the slide starts clean next time. */
function stopRace() {
  if (raceTl) raceTl.kill();
  raceTl = null;
  gsap.set(['#tokA', '#tokB'], { clearProps: 'all' });
  document.getElementById('race-log').replaceChildren();
}
