export default function Badge({ tone = 'sage', className, children, ...rest }) {
  const classes = ['satis-badge', `satis-badge--${tone}`, className].filter(Boolean).join(' ');
  return <span className={classes} {...rest}>{children}</span>;
}
