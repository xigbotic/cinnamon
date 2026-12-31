import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const { cleanTitle, titleArtistMatch, looseMatch } = await load("src/main/match.ts");

test("drops Spotify's version endings", () => {
  for (const ending of ["2011 Remaster", "Remastered 2009", "Live", "Radio Edit", "Sped Up", "feat. Someone"]) {
    assert.equal(cleanTitle(`Song - ${ending}`), "Song", ending);
  }
  assert.equal(cleanTitle("Song - Live - 2011 Remaster"), "Song");
});

test("keeps dashes that are part of the name", () => {
  for (const title of ["Song - Part 2", "Tick-Tock", "Live", "Alive"]) assert.equal(cleanTitle(title), title);
});

test("matches the same song written differently", () => {
  assert.ok(titleArtistMatch("Armed & Dangerous", "Juice WRLD", "Armed And Dangerous (feat. X)", "Juice Wrld"));
});

test("rejects other songs and artists", () => {
  assert.ok(!titleArtistMatch("Lucid Dreams", "Juice WRLD", "Lucid Dreams", "Someone Else"));
  assert.ok(!looseMatch("db", "dbking"));
});

test("tells apart songs that share a name", () => {
  assert.ok(!titleArtistMatch("Tick Tock (In The Air)", "Juice WRLD", "Tick Tock (Run Away)", "Juice WRLD"));
});
