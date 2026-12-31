import type { NowPlaying } from "../../shared/types";

/**
 * When to look a cover up in the catalog, in ms after the track starts. The
 * player usually has its own by the first. The later ones are for lookups that
 * failed (no connection, too many requests), not for songs the catalog lacks.
 */
const LOOKUPS = [2500, 8000, 20000, 60000];

/** Finds a cover for tracks the player gives none for, e.g. some radio and animated covers. */
export class CoverFallback {
  private key = "";
  private received = false;
  private latest: NowPlaying | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    /** Resolves to null when there's no such cover; rejects when it's worth trying again. */
    private find: (state: NowPlaying) => Promise<string | null>,
    private show: (track: string, dataUrl: string) => void,
    private lookups = LOOKUPS
  ) {}

  onState(state: NowPlaying) {
    // Nothing playing forgets the track, since the windows drop its cover too:
    // players do this for a moment between songs, then report the same one.
    const key = state.track ? `${state.source}|${state.artist}|${state.track}` : "";
    this.latest = state;
    if (key === this.key) return;
    this.key = key;
    this.received = false;
    if (this.timer) clearTimeout(this.timer);
    if (key) this.schedule(key, 0);
  }

  /** The player sent its own cover for `track`. */
  onCover(track: string) {
    if (track === this.latest?.track) this.received = true;
  }

  private schedule(key: string, attempt: number) {
    if (attempt >= this.lookups.length) return;
    const wait = this.lookups[attempt] - (this.lookups[attempt - 1] ?? 0);
    this.timer = setTimeout(async () => {
      const wanted = () => this.key === key && !this.received;
      if (!wanted()) return;
      const state = this.latest!; // the album can arrive after the title
      try {
        const cover = await this.find(state);
        if (cover && wanted()) this.show(state.track!, cover);
      } catch {
        if (wanted()) this.schedule(key, attempt + 1);
      }
    }, wait);
  }
}
