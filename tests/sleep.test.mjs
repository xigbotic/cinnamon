import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const { SleepTimer } = await load("src/main/sleep.ts");
const song = { playing: true, track: "A", duration: 200, position: 10 };

function start(t, now = song) {
  t.mock.method(console, "log", () => {});
  let pauses = 0;
  const timer = new SleepTimer(() => pauses++, () => {}, () => now);
  return { timer, pauses: () => pauses };
}

test("pauses once after the chosen time", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const s = start(t);
  s.timer.set(15);
  t.mock.timers.tick(15 * 60_000 - 1);
  assert.equal(s.pauses(), 0);
  t.mock.timers.tick(1);
  assert.equal(s.pauses(), 1);
  assert.deepEqual(s.timer.status, {});
});

test("pauses at the end of the track", (t) => {
  const s = start(t);
  s.timer.set("track");
  s.timer.onState({ ...song, position: 150 });
  assert.equal(s.pauses(), 0);
  s.timer.onState({ ...song, position: 199 });
  s.timer.onState({ ...song, position: 200 });
  assert.equal(s.pauses(), 1);
});

test("can be turned off", (t) => {
  const s = start(t);
  s.timer.set("track");
  s.timer.set(null);
  s.timer.onState({ ...song, track: "B" });
  assert.equal(s.pauses(), 0);
});
