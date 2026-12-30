// Feedback shared by ProgressBar and IntakeRing.
// Colour says which metric, length says how far, green is saved for the goal (from 95%).
// "floor" goals (reach it) build up: the colour deepens, glows from 85%, then pops once.
// "ceiling" goals (stay under it) stay calm: one steady colour, a quiet green, red past 105%.
export function feedback(value, goal, metric, color) {
  const fraction = goal > 0 ? Math.max(0, value / goal) : 0;
  const own = `var(--satis-${color})`;

  let state = 'filling';
  if (metric === 'ceiling' && fraction > 1.05) state = 'over';
  else if (fraction >= 0.95) state = 'hit';

  const builds = metric !== 'ceiling' && state === 'filling';
  const depth = builds ? Math.round(70 + 30 * Math.min(1, fraction / 0.85)) : 100;

  let paint = own;
  if (state === 'over') paint = 'var(--satis-danger)';
  else if (state === 'hit') paint = 'var(--satis-success)';
  else if (depth < 100) paint = `color-mix(in srgb, ${own} ${depth}%, var(--satis-border))`;

  const near = builds && fraction >= 0.85 ? Math.min(1, (fraction - 0.85) / 0.1) : 0;
  const glow = near ? `color-mix(in srgb, ${own} ${Math.round(35 + 35 * near)}%, transparent)` : null;

  return { fraction, state, paint, glow };
}
