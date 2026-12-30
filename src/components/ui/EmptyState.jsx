export default function EmptyState({ title, children, action }) {
  return (
    <div className="satis-empty">
      <div className="satis-empty__title">{title}</div>
      {children && <div style={{ fontSize: 13, lineHeight: 1.5 }}>{children}</div>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}
