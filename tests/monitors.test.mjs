import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const { fullscreenTargets, nextChoice } = await load("src/main/monitors.ts");
const two = ["11", "22"];

test("goes to the chosen monitor, all of them, or the player's", () => {
  assert.deepEqual(fullscreenTargets("current", two, "22"), ["22"]);
  assert.deepEqual(fullscreenTargets("11", two, "22"), ["11"]);
  assert.deepEqual(fullscreenTargets("all", two, "22"), two);
});

test("falls back to the player's monitor when the chosen one is unplugged", () => {
  assert.deepEqual(fullscreenTargets("22", ["11"], "11"), ["11"]);
});

test("the monitor button steps through each one, then all", () => {
  assert.equal(nextChoice("current", two, "11"), "22");
  assert.equal(nextChoice("22", two, "11"), "all");
  assert.equal(nextChoice("all", two, "11"), "11");
  assert.equal(nextChoice("gone", two, "22"), "all");
});
