import { format, isSameYear, isToday, parseISO } from 'date-fns';

// "14 Dec", with the year when it isn't this one.
export const shortDate = (date) => {
  const d = typeof date === 'string' ? parseISO(date) : date;
  return format(d, isSameYear(d, new Date()) ? 'd MMM' : 'd MMM yyyy');
};

export const dayLabel = (date) => (isToday(parseISO(date)) ? 'Today' : shortDate(date));

export const timeSpan = (days) => {
  const [n, unit] = days < 14 ? [days, 'day'] : [Math.round(days / 7), 'week'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
};

export const timeOf = (date) => parseISO(date).getTime();
