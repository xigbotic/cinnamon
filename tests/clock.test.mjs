import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const { PlayerClock } = await load("src/renderer/src/clock.ts");

const START = 1_000_000;
/** Apple Music's reports: whole seconds, 1.0113 s apart, starting at some fraction of a second. */
function* apple(from, seconds) {
  for (let t = 0; t < seconds; t += 1.0113) {
    const real = from + t;
    yield { real, now: START + t * 1000, state: { playing: true, track: "A", position: Math.floor(real), at: START + t * 1000, positionStep: 1, duration: 300 } };
  }
}

test("closes in on the real position from whole-second reports", () => {
  for (const from of [10, 10.3, 10.6, 10.97]) {
    const clock = new PlayerClock();
    let first = true;
    let last;
    for (const r of apple(from, 95)) {
      clock.report(r.state, first, r.now);
      first = false;
      assert.ok(Math.abs(clock.position(r.now) - r.real) <= 0.55, `starts within half a second (${from})`);
      last = r;
    }
    assert.ok(Math.abs(clock.position(last.now) - last.real) < 0.06, `ends up close (${from})`);
  }
});

test("never runs backwards while playing", () => {
  const clock = new PlayerClock();
  let shown = -1;
  let first = true;
  for (const r of apple(20.8, 60)) {
    clock.report(r.state, first, r.now);
    first = false;
    for (let ms = 0; ms < 1000; ms += 50) {
      const p = clock.position(r.now + ms);
      assert.ok(p >= shown - 1e-9);
      shown = p;
    }
  }
});

test("takes an exact position as it is", () => {
  const clock = new PlayerClock();
  clock.report({ playing: true, track: "A", position: 42.25, at: START, positionStep: 0, duration: 200 }, true, START + 30);
  assert.ok(Math.abs(clock.position(START + 1000) - 43.25) < 0.001);
});

test("follows a seek made in the player, forwards or back", () => {
  for (const to of [150, 5]) {
    const clock = new PlayerClock();
    clock.report({ playing: true, position: 60, at: START, positionStep: 1, duration: 200 }, true, START);
    clock.report({ playing: true, position: to, at: START + 1000, positionStep: 1, duration: 200 }, false, START + 1000);
    assert.ok(Math.abs(clock.position(START + 1000) - to) <= 0.5);
  }
});

test("recovers from one wrong report instead of staying ahead", () => {
  const clock = new PlayerClock();
  let first = true;
  let n = 0;
  for (const r of apple(30.2, 12)) {
    if (++n === 4) r.state.position += 2;
    clock.report(r.state, first, r.now);
    first = false;
    if (n > 5) assert.ok(Math.abs(clock.position(r.now + 900) - r.real - 0.9) < 0.6);
  }
});

test("holds still while paused", () => {
  const clock = new PlayerClock();
  clock.report({ playing: true, position: 10, at: START, positionStep: 1, duration: 200 }, true, START);
  const paused = { playing: false, position: 11, at: START + 1200, positionStep: 1, duration: 200 };
  clock.report(paused, false, START + 1200);
  const p = clock.position(START + 1200);
  clock.report({ ...paused, at: START + 4200 }, false, START + 4200);
  assert.equal(clock.position(START + 9000), p);
  assert.ok(p >= 10.7 && p <= 12.3);
});

test("works with a helper that doesn't send the newer fields", () => {
  const clock = new PlayerClock();
  clock.report({ playing: true, track: "A", position: 10 }, true, START);
  assert.ok(Math.abs(clock.position(START + 1000) - 11.5) < 0.001);
});
