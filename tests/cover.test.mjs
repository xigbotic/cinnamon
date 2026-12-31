import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { load } from "./load.mjs";

const { CoverFallback } = await load("src/main/cover.ts");
const A = { playing: true, track: "A", artist: "x", source: "apple" };

function setup(find) {
  const shown = [];
  let calls = 0;
  const f = new CoverFallback((s) => (calls++, find(s, calls)), (track, url) => shown.push(`${track} ${url}`), [10, 25, 40]);
  return { f, shown, calls: () => calls };
}

test("looks a cover up when the player sends none", async () => {
  const { f, shown, calls } = setup(async () => "url");
  f.onState(A);
  f.onState(A);
  await wait(80);
  assert.deepEqual(shown, ["A url"]);
  assert.equal(calls(), 1);
});

test("leaves the player's own cover alone", async () => {
  const { f, shown } = setup(async () => "url");
  f.onState(A);
  f.onCover("A");
  await wait(40);
  assert.deepEqual(shown, []);
});

test("tries again after a failure, but not when there's no such cover", async () => {
  const flaky = setup(async (_s, n) => {
    if (n < 3) throw new Error("offline");
    return "url";
  });
  const none = setup(async () => null);
  flaky.f.onState(A);
  none.f.onState(A);
  await wait(120);
  assert.deepEqual(flaky.shown, ["A url"]);
  assert.equal(none.calls(), 1);
});

test("finds it again after the player briefly reports nothing", async () => {
  const { f, shown } = setup(async () => "url");
  f.onState(A);
  await wait(30);
  f.onState({ playing: false, track: null });
  f.onState(A);
  await wait(30);
  assert.deepEqual(shown, ["A url", "A url"]);
});

test("drops a slow answer for the song before", async () => {
  const { f, shown } = setup(async (s) => (await wait(s.track === "A" ? 40 : 0), s.track));
  f.onState(A);
  await wait(20);
  f.onState({ ...A, track: "B" });
  await wait(80);
  assert.deepEqual(shown, ["B B"]);
});
