import type { Lyrics } from "../../../shared/types";

export interface WordTiming {
  text: string;
  start: number;
  end: number;
}

/** Pace when the song doesn't give one, in seconds per unit of weight (see wordWeight). */
const DEFAULT_PACE = 0.16;
/** A line's words end this far into the gap before the next line. */
const LINE_FILL = 0.92;
/** When a line is the last one, assume this long before the song moves on. */
const LAST_LINE_GAP = 4;

/** Rough syllable count; for scripts without Latin vowels, about one per two letters. */
function syllables(word: string): number {
  const w = word.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");
  if (!w) return 0;
  if (/^\d+$/.test(w)) return w.length;
  let n = w.match(/[aeiouy]+/g)?.length ?? Math.ceil(w.length / 2);
  // Silent endings: "love", "played", "makes".
  if (n > 1 && /[^aeiouyl]e$|[^aeiouytd]ed$|[^aeiouysxz]es$/.test(w)) n--;
  return n;
}

/** How long a word takes to sing, next to the others in its line. */
function wordWeight(token: string): number {
  const word = token.trim();
  const letters = word.replace(/[^\p{L}\p{N}]/gu, "").length;
  const pause = /[,.;:!?\u2014)]$/.test(word) ? 0.5 : 0;
  return Math.max(0.2, syllables(word) + letters * 0.2 + pause);
}

const tokensOf = (text: string) => text.match(/\S+\s*/g) ?? [];
const weigh = (tokens: string[]) => tokens.reduce((sum, t) => sum + wordWeight(t), 0);

const paces = new WeakMap<Lyrics, number>();

/**
 * The song's own pace, in seconds per unit of weight: most of its lines are at
 * least this quick, so a line with a long gap after it isn't stretched to fill it.
 */
function songPace(lyrics: Lyrics): number {
  let pace = paces.get(lyrics);
  if (pace === undefined) {
    const rates: number[] = [];
    lyrics.lines.forEach((line, i) => {
      const next = lyrics.lines[i + 1];
      const weight = weigh(tokensOf(line.text));
      if (next && weight > 0) rates.push(Math.max(0.3, next.time - line.time) / weight);
    });
    rates.sort((a, b) => a - b);
    pace = rates.length < 4 ? DEFAULT_PACE : rates[Math.floor(rates.length * 0.7)] * LINE_FILL;
    paces.set(lyrics, pace);
  }
  return pace;
}

/**
 * Word timings for a line. Uses the source's own per-word stamps when it has
 * them; otherwise spreads the line across its words by syllables at the song's
 * pace, finishing a little before the next line starts.
 */
export function lineWords(lyrics: Lyrics, idx: number): WordTiming[] {
  const line = lyrics.lines[idx];
  if (!line) return [];
  const nextTime = lyrics.lines[idx + 1]?.time ?? line.time + LAST_LINE_GAP;
  const gap = Math.max(0.3, nextTime - line.time);

  if (line.words?.length) {
    return line.words.map((w, i) => {
      const next = line.words![i + 1]?.time;
      const end = next ?? Math.min(nextTime, w.time + Math.max(0.3, w.text.length * 0.1));
      return { text: w.text, start: w.time, end: Math.max(end, w.time + 0.05) };
    });
  }

  // Keep each word's trailing space with it so the spans re-join exactly.
  const tokens = tokensOf(line.text);
  if (tokens.length === 0) return [];
  const weights = tokens.map(wordWeight);
  const total = weights.reduce((a, b) => a + b, 0);
  const sung = Math.min(gap * LINE_FILL, Math.max(0.4, total * songPace(lyrics)));
  let t = line.time;
  return tokens.map((text, i) => {
    const d = (weights[i] / total) * sung;
    const w = { text, start: t, end: t + d };
    t += d;
    return w;
  });
}

/** Replaces an element's text with one span per word; returns the spans. */
export function buildWordSpans(el: HTMLElement, words: WordTiming[]): HTMLElement[] {
  el.textContent = "";
  el.classList.add("karaoke");
  return words.map((w) => {
    const span = document.createElement("span");
    span.className = "kw";
    span.textContent = w.text;
    el.appendChild(span);
    return span;
  });
}

/** Undo buildWordSpans, back to plain text. */
export function clearWordSpans(el: HTMLElement, text: string) {
  if (!el.classList.contains("karaoke")) return;
  el.classList.remove("karaoke");
  el.textContent = text;
}

/** The fill each word was last given. */
const painted = new WeakMap<HTMLElement, string>();

/** Sets each word's fill (the --p custom property, 0..1) for position `pos`. */
export function paintWords(spans: HTMLElement[], words: WordTiming[], pos: number) {
  for (let i = 0; i < spans.length; i++) {
    const w = words[i];
    if (!w) continue;
    const p = Math.max(0, Math.min(1, (pos - w.start) / (w.end - w.start)));
    const v = p.toFixed(3);
    // Compared here, not in the page: most words haven't changed since last frame.
    if (painted.get(spans[i]) !== v) {
      painted.set(spans[i], v);
      spans[i].style.setProperty("--p", v);
    }
  }
}
