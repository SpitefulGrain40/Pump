// Satis colours as plain values, for Chart.js (which can't read CSS variables)
// and SVG charts. The source is src/styles/satis-tokens.css.
export const PALETTE = {
  sage: '#88aa99',
  success: '#2fce85',
  honey: '#cba45c',
  clay: '#d18b6b',
  clayDeep: '#b87a6d',
  slate: '#6f9cb8',
  danger: '#e0594d',
  page: '#0a1410',
  surface: '#0e1c14',
  card: '#111f17',
  border: '#1c2e22',
  textStrong: '#e6f0ea',
  text: '#c8ddd2',
  textSecondary: '#7a9e8a',
  textDim: '#668d75',
  onSuccess: '#06281a',
  forestHero: '#244e34',
};

// One fixed colour per metric, everywhere it appears.
export const METRIC_COLORS = {
  calories: PALETTE.honey,
  protein: PALETTE.clay,
  water: PALETTE.slate,
  weight: PALETTE.slate,
  leanmass: PALETTE.sage,
  bodyfat: PALETTE.clayDeep,
  waist: PALETTE.text,
  workouts: PALETTE.sage,
  volume: PALETTE.sage,
};

// Goal and target lines.
export const TARGET_COLOR = PALETTE.honey;

// A see-through version, e.g. for the area under a line.
export const fade = (hex, alpha) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${alpha})`;
};
