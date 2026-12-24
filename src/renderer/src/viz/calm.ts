import type { AudioFrame } from "./types";

/**
 * "Reduce flashing": the same music with the snap taken out. Every visualizer
 * reads its levels and beats from the audio frame, so smoothing that one place
 * calms all of them. Beats arrive as a low swell instead of a jump, and levels
 * rise and fall over a few hundred milliseconds.
 */
export class Calmer {
  private out: AudioFrame | null = null;

  /** Starts over from the next frame, so switching on doesn't replay old levels. */
  reset() {
    this.out = null;
  }

  apply(f: AudioFrame, dt: number): AudioFrame {
    const o = (this.out ??= {
      ...f,
      spec: f.spec.slice(),
      peaks: f.peaks.slice(),
      notes: f.notes.slice(),
      chroma: f.chroma.slice(),
      beat: 0,
    });
    o.wave = f.wave;
    o.waveL = f.waveL;
    o.waveR = f.waveR;
    const up = 1 - Math.exp(-dt * 3.5);
    const down = 1 - Math.exp(-dt * 2);
    const ease = (from: number, to: number) => from + (to - from) * (to > from ? up : down);
    for (const key of ["spec", "peaks", "notes", "chroma"] as const) {
      for (let i = 0; i < o[key].length; i++) o[key][i] = ease(o[key][i], f[key][i]);
    }
    for (const key of ["bass", "mid", "treble", "energy"] as const) o[key] = ease(o[key], f[key]);
    o.beat = ease(o.beat, f.beat * 0.4);
    return o;
  }
}
