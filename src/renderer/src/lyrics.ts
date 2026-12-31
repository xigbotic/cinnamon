import "./lyrics.css";
import type { CinnamonApi, Lyrics, NowPlaying } from "../../../shared/types";
import { PlayerClock } from "./clock";
import { lineWords, buildWordSpans, paintWords, type WordTiming } from "./karaoke";

declare global {
  interface Window {
    cinnamon: CinnamonApi;
  }
}

// Same lead as the main lyrics view (see main.ts); the user's offset is added on top.
const BASE_LYRIC_LEAD = 1.0;

const currentEl = document.getElementById("current")!;
const nextEl = document.getElementById("next")!;
const body = document.body;

let lyrics: Lyrics | null = null;
let offset = 0;
let track: string | null = null;
let artist = "";
let playing = false;
const clock = new PlayerClock();
let shownIdx = -2; // -2 = nothing rendered yet
let karaoke = true;
let words: WordTiming[] = [];
let spans: HTMLElement[] = [];

function setLine(el: HTMLElement, text: string, animate: boolean) {
  if (el.textContent === text) return;
  el.textContent = text;
  if (animate) {
    el.classList.remove("enter");
    void el.offsetWidth; // restart the animation
    el.classList.add("enter");
  }
}

/** Title fallback when there's nothing synced to show. */
function showTitle() {
  shownIdx = -2;
  words = [];
  spans = [];
  currentEl.classList.remove("karaoke");
  setLine(currentEl, track ? `♪ ${track}` : "", false);
  setLine(nextEl, track ? artist : "", false);
}

function tick() {
  body.classList.toggle("idle", !track);
  body.classList.toggle("paused", !!track && !playing);
  if (!track || !lyrics || !lyrics.synced || lyrics.lines.length === 0) {
    showTitle();
    return;
  }
  const p = clock.position() + offset + BASE_LYRIC_LEAD;
  let idx = -1;
  for (let i = 0; i < lyrics.lines.length; i++) {
    if (lyrics.lines[i].time <= p) idx = i;
    else break;
  }
  if (idx === shownIdx) return;
  shownIdx = idx;
  const line = (i: number) => (i >= 0 && i < lyrics!.lines.length ? lyrics!.lines[i].text || "♪" : "");
  // Before the first line, preview it rather than showing an empty strip.
  currentEl.classList.remove("karaoke");
  currentEl.textContent = "";
  setLine(currentEl, idx >= 0 ? line(idx) : "♪", true);
  setLine(nextEl, line(idx + 1), true);
  words = karaoke && idx >= 0 ? lineWords(lyrics, idx) : [];
  spans = words.length ? buildWordSpans(currentEl, words) : [];
}

function karaokeFrame() {
  requestAnimationFrame(karaokeFrame);
  tick();
  if (spans.length) paintWords(spans, words, clock.position() + offset + BASE_LYRIC_LEAD);
}
requestAnimationFrame(karaokeFrame);

window.cinnamon.onState((s: NowPlaying) => {
  const changed = s.track !== track;
  track = s.track;
  artist = s.artist ?? "";
  playing = s.playing;
  clock.report(s, changed);
  if (changed) shownIdx = -2;
});

window.cinnamon.onLyrics((l) => {
  // Lyrics can arrive for the previous track while a new one starts.
  lyrics = l && (!track || l.track === track) ? l : null;
  shownIdx = -2;
});

window.cinnamon.onLyricOffset((v) => {
  offset = v;
  shownIdx = -2;
});

window.cinnamon.onPrefs((p) => {
  body.classList.remove("size-s", "size-m", "size-l");
  body.classList.add(`size-${p.floatingSize}`);
  body.classList.toggle("locked", p.floatingLocked);
  body.classList.toggle("unlocked", !p.floatingLocked);
  if (p.karaoke !== karaoke) {
    karaoke = p.karaoke;
    shownIdx = -2; // redraw the current line with or without word spans
  }
});

