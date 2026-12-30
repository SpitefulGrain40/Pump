export default function Button({ variant = 'primary', size = 'md', className, children, ...rest }) {
  const classes = ['satis-btn', `satis-btn--${variant}`, `satis-btn--${size}`, className].filter(Boolean).join(' ');
  return <button className={classes} {...rest}>{children}</button>;
}
