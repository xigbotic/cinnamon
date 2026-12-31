/**
 * Finds drum hits in the audio itself, about 3 ms at a time, instead of by
 * comparing one drawn frame's spectrum with the last. So a hit is caught as it
 * starts, and the same ones are caught at any frame rate.
 *
 * Three low bands are followed on a log scale, where a kick is a sudden jump
 * whatever the volume, and a held bass note or a swelling pad isn't.
 */

/** Samples per step. */
const HOP = 128;
/** Edges of the bands, in Hz: sub, kick body, kick knock. */
const BANDS = [
  [25, 70],
  [60, 130],
  [110, 240],
] as const;
/** Quietest level that counts, so near-silence can't make a beat. */
const FLOOR = 0.003;
/** How far back (seconds) a jump is measured from. */
const LOOKBACK = 0.03;
/** Jump needed across the bands, in natural-log units, and how far above the recent average. */
const MIN_JUMP = 0.42;
const OVER_AVERAGE = 2.2;
/** Shortest time between two hits. */
const GAP = 0.13;

/** One second-order filter section. */
class Biquad {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  constructor(
    private b0: number,
    private b1: number,
    private b2: number,
    private a1: number,
    private a2: number
  ) {}

  static pass(kind: "low" | "high", hz: number, rate: number): Biquad {
    const w = (2 * Math.PI * hz) / rate;
    const c = Math.cos(w);
    const alpha = Math.sin(w) * Math.SQRT1_2;
    const a0 = 1 + alpha;
    const edge = (kind === "low" ? 1 - c : 1 + c) / a0;
    return new Biquad(edge / 2, kind === "low" ? edge : -edge, edge / 2, (-2 * c) / a0, (1 - alpha) / a0);
  }

  run(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

class Band {
  private low: Biquad;
  private high: Biquad;
  private level = 0;
  private release: number;
  /** Recent log levels, one per hop. */
  private past: Float32Array;
  private at = 0;

  constructor(lo: number, hi: number, rate: number) {
    this.high = Biquad.pass("high", lo, rate);
    this.low = Biquad.pass("low", hi, rate);
    // Slow enough to ride over the gaps between a low note's own waves.
    this.release = Math.exp(-1 / (rate * 0.045));
    this.past = new Float32Array(Math.max(2, Math.round((LOOKBACK * rate) / HOP))).fill(Math.log(FLOOR));
  }

  run(x: number) {
    const v = Math.abs(this.low.run(this.high.run(x)));
    this.level = Math.max(v, this.level * this.release);
  }

  /** How far the level has jumped above its recent low... high enough to be a hit when large. */
  jump(): number {
    const now = Math.log(Math.max(FLOOR, this.level));
    let top = -Infinity;
    for (const p of this.past) top = Math.max(top, p);
    // Against the loudest recent level, so a note's own ripple never counts.
    const rise = now - this.past[this.at];
    this.past[this.at] = now;
    this.at = (this.at + 1) % this.past.length;
    return now >= top ? Math.max(0, rise) : 0;
  }
}

export class BeatDetector {
  private bands: Band[];
  private filled = 0;
  private average = 0;
  private wait = 0.1; // the filters need a moment to settle
  private forget: number;

  constructor(private rate: number) {
    this.bands = BANDS.map(([lo, hi]) => new Band(lo, hi, rate));
    this.forget = 1 - Math.exp(-HOP / (rate * 0.8));
  }

  /** Feeds the next samples; true when a hit started in them. */
  process(samples: Float32Array, from = 0): boolean {
    let hit = false;
    for (let i = from; i < samples.length; i++) {
      for (const b of this.bands) b.run(samples[i]);
      if (++this.filled < HOP) continue;
      this.filled = 0;
      if (this.step()) hit = true;
    }
    return hit;
  }

  private step(): boolean {
    let jump = 0;
    for (const b of this.bands) jump += b.jump();
    jump /= this.bands.length;
    this.wait -= HOP / this.rate;
    const hit = this.wait <= 0 && jump > MIN_JUMP && jump > this.average * OVER_AVERAGE;
    if (hit) this.wait = GAP;
    this.average += (jump - this.average) * this.forget;
    return hit;
  }
}

/** Samples kept to find where the last read ended. */
const MARK = 48;

/**
 * Turns overlapping reads of "the latest N samples" into a gapless stream, by
 * finding where the previous read ended. The audio clock alone can be a few
 * blocks out, and a gap or repeat would click like a drum.
 */
export class Stitcher {
  private mark = new Float32Array(MARK);
  private started = false;

  /** Index of the first new sample, or -1 when the reads don't overlap. */
  next(buf: Float32Array): number {
    const end = buf.length;
    let from = -1;
    if (this.started) {
      // Newest first. The audio thread writes in blocks of 128.
      for (let p = end; p >= MARK && from < 0; p -= 128) {
        let k = 0;
        while (k < MARK && buf[p - MARK + k] === this.mark[k]) k++;
        if (k === MARK) from = p;
      }
    }
    this.mark.set(buf.subarray(end - MARK));
    this.started = true;
    return from;
  }
}
