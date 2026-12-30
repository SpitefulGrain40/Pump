export default function BottomNav({ items, activeId, onChange }) {
  return (
    <nav className="satis-nav" role="tablist" aria-label="Primary">
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-current={active ? 'page' : undefined}
            className={`satis-tab${active ? ' satis-tab--active' : ''}`}
            onClick={() => onChange?.(item.id)}
          >
            <span className="satis-tab__ic">{item.icon}</span>
            <span className="satis-tab__name">{item.label}</span>
            <span className="satis-tab__rule" />
          </button>
        );
      })}
    </nav>
  );
}
