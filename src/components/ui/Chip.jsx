export default function Chip({ variant = 'filter', selected, className, children, ...rest }) {
  const classes = ['satis-chip', variant !== 'filter' && `satis-chip--${variant}`, selected && 'satis-chip--on', className]
    .filter(Boolean)
    .join(' ');
  return (
    // Only chips that hold a selection are announced as toggles
    <button type="button" aria-pressed={selected === undefined ? undefined : !!selected} {...rest} className={classes}>
      {children}
    </button>
  );
}
