import type { NowPlaying } from "../../../shared/types";

/** Corrections bigger than this (seconds) are jumps; smaller ones are eased in. */
const JUMP = 0.75;
/** How quickly a small correction is eased in, in seconds. */
const EASE = 0.8;
/** Slack for delays between the player, the helper and here, in seconds. */
const SLACK = 0.08;

/**
 * Where the song is right now, worked out from reports about once a second.
 *
 * Apple Music rounds its position down to a whole second, so one report only
 * says the song is somewhere in the next second. But its reports come slightly
 * more than a second apart, so each one rules out a little more. This keeps the
 * range that every report since the last jump agrees on, and uses its middle.
 */
export class PlayerClock {
  /** The song's position at time zero, somewhere from lo to hi. */
  private lo = 0;
  private hi = 0;
  private playing = false;
  private held = 0; // position while paused
  private duration = 0;
  /** What's left of a correction being eased in, and when it began. */
  private shift = 0;
  private shiftAt = 0;

  /** Takes a report. Set `fresh` when it's for a new song. */
  report(state: NowPlaying, fresh: boolean, now = Date.now()) {
    const shown = this.position(now);
    const wasPlaying = this.playing;
    // An older main process (a dev reload) doesn't send these two.
    const at = (state.at ?? now) / 1000;
    const step = state.positionStep ?? 1;
    const position = state.position ?? 0;
    this.duration = state.duration ?? 0;
    this.playing = state.playing;

    if (!state.playing) {
      const fits = !fresh && shown > position - 0.3 && shown < position + step + 0.3;
      this.held = fits ? shown : position + step / 2;
      return;
    }

    const lo = position - at;
    const hi = lo + step;
    const agrees = lo <= this.hi + SLACK && hi >= this.lo - SLACK;
    if (fresh || !wasPlaying || !agrees) {
      this.lo = lo;
      this.hi = hi;
    } else {
      const a = Math.max(this.lo, lo);
      const b = Math.min(this.hi, hi);
      // Within the slack they can just miss each other: meet in between.
      this.lo = Math.min(a, (a + b) / 2);
      this.hi = Math.max(b, (a + b) / 2);
    }
    this.easeFrom(shown, fresh, now);
  }

  /** The song was moved to `position` from here. */
  jump(position: number, now = Date.now()) {
    this.held = position;
    this.shift = 0;
    // The player gets there a moment after it's asked.
    this.lo = position - now / 1000 - 0.3;
    this.hi = position - now / 1000 + 0.05;
  }

  /** Plays or pauses from wherever the clock is, ignoring the reported position. */
  setPlaying(playing: boolean, now = Date.now()) {
    if (playing === this.playing) return;
    const p = this.position(now);
    this.playing = playing;
    this.jump(p, now);
  }

  position(now = Date.now()): number {
    let p = this.held;
    if (this.playing) p = this.target(now) + this.shift * Math.exp(-(now - this.shiftAt) / 1000 / EASE);
    return Math.max(0, this.duration > 0 ? Math.min(p, this.duration) : p);
  }

  private target(now: number) {
    return (this.lo + this.hi) / 2 + now / 1000;
  }

  /** Slides from what's on screen to the new answer, without ever running backwards. */
  private easeFrom(shown: number, fresh: boolean, now: number) {
    const off = shown - this.target(now);
    this.shift = fresh || Math.abs(off) > JUMP ? 0 : off;
    this.shiftAt = now;
  }
}
