// Catches typing mistakes in figures the calorie maths depends on. Each check takes
// what was typed and returns a message, or null when it's fine or empty.
// Limits are wide on purpose: only impossible figures are stopped.
const SLIPS = [10, 100, 0.1, 0.01, 0.001]; // missing or extra digits, metres for cm, ml for litres

const show = (n) => n.toLocaleString('en-GB');

// likely: where most real values fall, used only to pick a sensible suggestion
function makeCheck({ name, unit, min, max, likely }) {
  return (typed) => {
    const value = parseFloat(typed);
    if (Number.isNaN(value) || (value >= min && value <= max)) return null;
    const suggestion = SLIPS.map((slip) => Math.round(value * slip * 10) / 10).find((n) => n >= likely[0] && n <= likely[1]);
    return `${name} should be between ${show(min)} and ${show(max)} ${unit}.${suggestion ? ` Did you mean ${show(suggestion)}?` : ''}`;
  };
}

export const checkHeight = makeCheck({ name: 'Height', unit: 'cm', min: 100, max: 250, likely: [140, 215] });
export const checkWeight = makeCheck({ name: 'Weight', unit: 'kg', min: 30, max: 300, likely: [40, 200] });
export const checkCalories = makeCheck({ name: 'Calories', unit: 'kcal', min: 800, max: 10000, likely: [1200, 5000] });
export const checkProtein = makeCheck({ name: 'Protein', unit: 'g', min: 20, max: 500, likely: [60, 300] });
export const checkWater = makeCheck({ name: 'Water', unit: 'litres', min: 0.5, max: 10, likely: [1, 6] });

// A target weight also has to be in the direction of the goal
export function checkTargetWeight(typed, { intent, currentWeight }) {
  const outside = checkWeight(typed);
  const target = parseFloat(typed);
  const current = parseFloat(currentWeight);
  if (outside || !(target > 0) || !(current > 0)) return outside;
  if (intent === 'cut' && target >= current) return `Cut is for losing weight, so your target should be below ${show(current)} kg.`;
  if (intent === 'bulk' && target <= current) return `Bulk is for gaining weight, so your target should be above ${show(current)} kg.`;
  return null;
}

// One end of a lowest-to-highest pair. range: { min, max } as typed.
export function checkRangeEnd(end, range, check) {
  const problem = check(range[end]);
  if (problem) return problem;
  const min = parseFloat(range.min);
  const max = parseFloat(range.max);
  if (!(min > max)) return null;
  return end === 'min' ? `The lowest can't be above the highest, ${show(max)}.` : `The highest can't be below the lowest, ${show(min)}.`;
}
