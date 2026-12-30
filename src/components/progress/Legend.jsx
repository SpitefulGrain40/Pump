// items: [{ label, color, outline }]
export default function Legend({ items }) {
  return (
    <div className="flex justify-center gap-4 mt-3.5 text-xs text-text-muted">
      {items.map(({ label, color, outline }) => (
        <span key={label} className="flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-[3px] border-[1.5px]"
            style={{ borderColor: color, background: outline ? 'transparent' : color }}
          />
          {label}
        </span>
      ))}
    </div>
  );
}
