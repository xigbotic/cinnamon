/**
 * Where fullscreen goes: "current" (the monitor the player is on), "all", or
 * one monitor's id.
 */
export type FullscreenChoice = string;

/** The monitors fullscreen should cover. `here` is the one the player is on. */
export function fullscreenTargets(choice: FullscreenChoice, monitors: string[], here: string): string[] {
  if (choice === "all") return monitors;
  return [monitors.includes(choice) ? choice : here]; // unplugged: use the player's
}

/** The choice after this one: each monitor in turn, then all of them. */
export function nextChoice(choice: FullscreenChoice, monitors: string[], here: string): FullscreenChoice {
  const order = [...monitors, "all"];
  const now = choice === "all" ? choice : fullscreenTargets(choice, monitors, here)[0];
  return order[(order.indexOf(now) + 1) % order.length];
}
