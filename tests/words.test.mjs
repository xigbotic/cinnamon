import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const { lineWords } = await load("src/renderer/src/karaoke.ts");
const song = (...lines) => ({ track: "A", synced: true, lines: lines.map(([time, text, words]) => ({ time, text, words })) });

test("keeps the source's own word times", () => {
  const words = [{ time: 1, text: "Hey " }, { time: 1.6, text: "there" }];
  assert.deepEqual(lineWords(song([1, "Hey there", words], [4, "x"]), 0).map((w) => w.start), [1, 1.6]);
});

test("spreads a line in order, inside its gap, with nothing lost", () => {
  const lyrics = song([10, "one extraordinary, little   word"], [13, "next"]);
  const words = lineWords(lyrics, 0);
  assert.equal(words.map((w) => w.text).join(""), lyrics.lines[0].text);
  assert.equal(words[0].start, 10);
  words.slice(1).forEach((w, i) => assert.ok(w.start === words[i].end && w.end > w.start));
  assert.ok(words.at(-1).end < 13);
});

test("gives more time to words with more syllables", () => {
  const [short, long] = lineWords(song([0, "through banana"], [2, "x"]), 0);
  assert.ok(long.end - long.start > (short.end - short.start) * 1.2);
});

test("doesn't stretch a line across an instrumental break", () => {
  const lines = Array.from({ length: 8 }, (_, i) => [i * 2, "four words in here"]);
  const words = lineWords(song(...lines, [16, "four words in here"], [60, "later"]), 8);
  assert.ok(words.at(-1).end < 19);
});

test("copes with other alphabets, symbols and empty lines", () => {
  for (const text of ["Привет мой мир", "愛してる", "— ... 42", "é à"]) {
    for (const w of lineWords(song([0, text], [3, "x"]), 0)) assert.ok(Number.isFinite(w.end) && w.end > w.start, text);
  }
  assert.deepEqual(lineWords(song([0, ""], [3, "x"]), 0), []);
});
