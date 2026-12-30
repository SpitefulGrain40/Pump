const SHIFT_NAMES = { day: 'day shift', night: 'night shift', off: 'off shift' };

export default function DayTile({ day, date, icon, activity, tint = 'plain', shift, shiftLabel = SHIFT_NAMES[shift], today, done, className, ...rest }) {
  const spoken = [today && 'Today', `${day} ${date}`, activity, shiftLabel, done && 'completed']
    .filter(Boolean)
    .join(', ');
  const classes = ['satis-day', tint !== 'plain' && `satis-day--${tint}`, today && 'satis-day--today', done && 'satis-day--done', className]
    .filter(Boolean)
    .join(' ');

  return (
    <button type="button" aria-label={spoken} aria-current={today ? 'date' : undefined} {...rest} className={classes}>
      {shift && <span className={shift === 'off' ? 'satis-day__shift' : `satis-day__shift satis-day__shift--${shift}`} />}
      <span className="satis-day__dow">{String(day).charAt(0)}</span>
      <span className="satis-day__date">{date}</span>
      <span className="satis-day__icon" aria-hidden>{icon}</span>
    </button>
  );
}
