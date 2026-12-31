import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const { parseLrc, syncLooksRight, parseDuration } = await load("src/main/lrc.ts");

const spread = (n, from, to) =>
  Array.from({ length: n }, (_, i) => ({ time: from + ((to - from) * i) / (n - 1), text: "la" }));

test("reads timed lines in order", () => {
  assert.deepEqual(parseLrc("[01:02.50]second\r\n[00:01.05]first\n[ar:Someone]"), [
    { time: 1.05, text: "first" },
    { time: 62.5, text: "second" },
  ]);
});

test("repeats a line that has several stamps", () => {
  assert.deepEqual(parseLrc("[00:10][00:50]chorus").map((l) => l.time), [10, 50]);
});

test("reads word timing and keeps the tags out of the text", () => {
  const [line] = parseLrc("[00:01.00]<00:01.00>Hey <00:01.50>there");
  assert.equal(line.text, "Hey there");
  assert.deepEqual(line.words.map((w) => [w.time, w.text.trim()]), [[1, "Hey"], [1.5, "there"]]);
});

test("accepts timing that fits the song", () => {
  assert.equal(syncLooksRight(spread(30, 10, 180), 200), true);
});

test("rejects lines squeezed into the first seconds", () => {
  assert.equal(syncLooksRight(spread(30, 0, 8), 200), false);
});

test("rejects lyrics from a much longer version", () => {
  assert.equal(syncLooksRight(spread(30, 10, 300), 200), false);
});

test("doesn't judge short lyrics or songs of unknown length", () => {
  assert.equal(syncLooksRight(spread(4, 0, 5), 200), true);
  assert.equal(syncLooksRight(spread(30, 0, 8), 0), true);
});

test("reads durations", () => {
  assert.equal(parseDuration("3:05"), 185);
  assert.equal(parseDuration("1:00:01"), 3601);
  assert.equal(parseDuration("n/a"), null);
});
