const HEIGHT = 104;

// Simple columns with a label at each end. bars: [{ key, value, color }]
export default function ColumnChart({ bars, from, to, said }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <div>
      <div role="img" aria-label={said} className="flex items-end gap-[5px]" style={{ height: HEIGHT }}>
        {bars.map((b) => (
          <div key={b.key} className="flex-1 rounded" style={{ height: Math.max(3, (b.value / max) * HEIGHT), background: b.color }} />
        ))}
      </div>
      <div className="flex justify-between mt-2 text-[11px] text-text-muted"><span>{from}</span><span>{to}</span></div>
    </div>
  );
}
