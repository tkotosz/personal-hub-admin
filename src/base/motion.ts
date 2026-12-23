/** How far a movement is at time `t`, 0 to 1: it begins at `start`, takes `length`, and starts and ends gently. */
export function phase(t: number, start: number, length: number): number {
  const f = Math.min(1, Math.max(0, (t - start) / length));
  return f * f * (3 - 2 * f);
}
