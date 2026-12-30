export default function Card({ accent, eyebrow, className, children, ...rest }) {
  const classes = ['satis-card', accent && 'satis-card--accent', className].filter(Boolean).join(' ');
  return (
    <div className={classes} {...rest}>
      {eyebrow != null && <div className="satis-eyebrow" style={{ marginBottom: 8 }}>{eyebrow}</div>}
      {children}
    </div>
  );
}
