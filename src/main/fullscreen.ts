import { BrowserWindow, screen, type Display } from "electron";
import { fullscreenTargets, nextChoice, type FullscreenChoice } from "./monitors";
import type { MonitorInfo } from "../../shared/types";

/**
 * Fullscreen on any monitor. The player's own window goes fullscreen on the
 * monitor it's on; any other monitor gets a window of its own, so the player
 * stays usable.
 */
export class Fullscreen {
  private on = false;
  private playerCovered = false;
  /** Extra windows, by monitor id. */
  private extra = new Map<string, BrowserWindow>();

  constructor(
    private player: () => BrowserWindow | null,
    private choice: () => FullscreenChoice,
    private textChoice: () => FullscreenChoice,
    private create: (d: Display, visualOnly: boolean, ready: (w: BrowserWindow) => void) => BrowserWindow
  ) {}

  /** Windows other than the player's that are showing fullscreen. */
  get windows(): BrowserWindow[] {
    return [...this.extra.values()].filter((w) => !w.isDestroyed());
  }

  /** Monitors from left to right, which is how they're numbered. */
  private displays(): Display[] {
    return screen.getAllDisplays().sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
  }

  /** The monitor the player is on (or returns to, while it's fullscreen or minimized). */
  private here(): string {
    const w = this.player();
    return String((w ? screen.getDisplayMatching(w.getNormalBounds()) : screen.getPrimaryDisplay()).id);
  }

  monitors(): MonitorInfo[] {
    return this.displays().map((d, i) => ({
      id: String(d.id),
      name: `Monitor ${i + 1}`,
      detail: [
        d.label,
        `${Math.round(d.size.width * d.scaleFactor)} × ${Math.round(d.size.height * d.scaleFactor)}`,
      ].filter(Boolean).join(", "),
    }));
  }

  /** The choices after the current ones, for the fullscreen toolbar's buttons. */
  next(): FullscreenChoice {
    return nextChoice(this.choice(), this.ids(), this.here());
  }
  nextText(): FullscreenChoice {
    return nextChoice(this.textChoice(), this.ids(), this.here());
  }

  /** Whether a window leaves the title and lyrics to another monitor. */
  visualOnly(w: BrowserWindow): boolean {
    const extra = [...this.extra].find(([, x]) => x === w);
    return this.isVisualOnly(extra ? extra[0] : this.here());
  }

  private isVisualOnly(id: string): boolean {
    return this.choice() === "all" && !fullscreenTargets(this.textChoice(), this.ids(), this.here()).includes(id);
  }

  private ids(): string[] {
    return this.displays().map((d) => String(d.id));
  }

  toggle() {
    if (this.on) this.exit();
    else {
      this.on = true;
      this.place();
    }
  }

  exit() {
    this.on = false;
    this.place();
  }

  /** The player left fullscreen: if that wasn't us, everything leaves. */
  playerLeft() {
    if (this.on && this.playerCovered) this.exit();
  }

  /** Puts fullscreen where it should be now: after a new choice, or a monitor coming or going. */
  place() {
    const displays = this.displays();
    const here = this.here();
    const targets = this.on
      ? fullscreenTargets(this.choice(), displays.map((d) => String(d.id)), here)
      : [];

    for (const [id, w] of [...this.extra]) {
      if (targets.includes(id)) continue;
      this.extra.delete(id); // first, so its closing isn't taken as the user's
      if (!w.isDestroyed()) w.destroy();
    }
    for (const d of displays) {
      const id = String(d.id);
      if (id !== here && targets.includes(id) && !this.extra.has(id)) this.open(d);
    }

    const player = this.player();
    this.playerCovered = targets.includes(here);
    if (player && player.isFullScreen() !== this.playerCovered) {
      player.setFullScreen(this.playerCovered);
      if (this.playerCovered) player.focus();
    }
  }

  private open(d: Display) {
    const id = String(d.id);
    const w = this.create(d, this.isVisualOnly(id), () => {
      if (w.isDestroyed()) return;
      w.setBounds(d.bounds); // again, in case the monitors are scaled differently
      w.show();
      w.setFullScreen(true);
    });
    this.extra.set(id, w);
    // Closed or taken out of fullscreen by something other than us (Alt+F4, F11).
    w.on("leave-full-screen", () => this.extra.get(id) === w && this.exit());
    w.on("closed", () => this.extra.get(id) === w && this.exit());
  }
}
