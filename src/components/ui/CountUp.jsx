import { useCount } from './useCount';

const decimals = (number) => (String(number).split('.')[1] || '').length;

export default function CountUp({ value, minDecimals = 0 }) {
  const shown = useCount(value);
  // Precision follows the target value, so it doesn't flicker mid-count
  const digits = Math.max(minDecimals, Math.min(2, decimals(value)));
  return shown.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
