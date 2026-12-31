import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const { BeatDetector, Stitcher } = await load("src/renderer/src/viz/beat.ts");
const RATE = 48000;

/** Ten seconds of a chord, with whatever `add` puts on top. */
function song(add = () => {}) {
  const d = new Float32Array(RATE * 10);
  for (let i = 0; i < d.length; i++) {
    for (const f of [220, 277, 330]) d[i] += 0.05 * Math.sin((2 * Math.PI * f * i) / RATE);
  }
  add(d);
  return d;
}

function kick(d, at, gain = 0.8) {
  let phase = 0;
  const s = Math.round(at * RATE);
  for (let i = 0; i < RATE * 0.28 && s + i < d.length; i++) {
    const x = i / RATE;
    phase += (2 * Math.PI * (50 + 110 * Math.exp(-x * 35))) / RATE;
    d[s + i] += gain * Math.sin(phase) * Math.exp(-x * 12) * Math.min(1, x * 800);
  }
}

/** When hits are noticed, fed the way frames at this rate would. */
function listen(d, fps) {
  const detector = new BeatDetector(RATE);
  const hits = [];
  const size = Math.round(RATE / fps);
  for (let i = 0; i + size <= d.length; i += size) {
    if (detector.process(d.subarray(i, i + size))) hits.push((i + size) / RATE);
  }
  return hits;
}

const beats = Array.from({ length: 18 }, (_, i) => 0.5 + i * 0.5);

test("catches every kick soon after it starts, at any frame rate and volume", () => {
  for (const gain of [0.8, 0.1]) {
    const d = song((x) => beats.forEach((b) => kick(x, b, gain)));
    for (const fps of [30, 60, 144]) {
      const hits = listen(d, fps);
      assert.equal(hits.length, beats.length, `${fps} fps, gain ${gain}`);
      hits.forEach((h, i) => assert.ok(h >= beats[i] && h - beats[i] < 0.02 + 1 / fps, `${h - beats[i]}`));
    }
  }
});

test("stays quiet for music without drums, a held bass note, and silence", () => {
  const heldBass = song((d) => {
    for (let i = 0; i < d.length; i++) d[i] += 0.6 * Math.sin((2 * Math.PI * 46 * i) / RATE);
  });
  for (const d of [song(), heldBass, new Float32Array(RATE * 5)]) assert.deepEqual(listen(d, 60), []);
});

test("joins overlapping reads without a gap or a repeat", () => {
  const d = Float32Array.from({ length: 40000 }, (_, i) => Math.sin(i * 0.031) + Math.sin(i * 0.00713));
  const stitch = new Stitcher();
  let end = 4096;
  assert.equal(stitch.next(d.subarray(0, end)), -1);
  for (const blocks of [6, 7, 0, 1, 25]) {
    end += blocks * 128;
    assert.equal(stitch.next(d.subarray(end - 4096, end)), 4096 - blocks * 128);
  }
  end += 4096 * 2;
  assert.equal(stitch.next(d.subarray(end - 4096, end)), -1, "too long a gap");
});
