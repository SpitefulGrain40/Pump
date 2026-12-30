import { PALETTE, TARGET_COLOR } from '../../utils/palette';

const W = 330;
const LEFT = 38;
const RIGHT = 8;
const TOP = 12;
const BOTTOM = 22;
const LABEL_GAP = 13; // closest two axis labels can sit without touching

const line = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

function AxisText({ x, y, fill = PALETTE.textSecondary, anchor = 'end', children }) {
  return <text x={x} y={y} fill={fill} fontSize="11" textAnchor={anchor}>{children}</text>;
}

// Every point is { t, value }, with t in milliseconds.
// domain: [from, to] in t. labels: [{ t, text, anchor }] under the chart.
// range: fixed [low, high]; without it the chart fits its data.
// projection: dashed continuation. hit: where it meets the goal. now: dotted marker.
// markers: diamonds for readings taken another way. onPick: makes points tappable.
export default function LineChart({
  points, color, domain, labels = [], said, height = 128, range, goal, projection, hit, now, markers = [], selected, onPick,
  formatAxis = (v) => v.toFixed(1),
}) {
  const values = [...points, ...(projection ?? []), ...markers].map((p) => p.value);
  if (goal != null) values.push(goal);
  const [low, high] = range ?? [Math.min(...values), Math.max(...values)];
  const pad = range ? 0 : (high - low || 1) * 0.12;

  const plotHeight = height - TOP - BOTTOM;
  const x = (t) => LEFT + ((t - domain[0]) / (domain[1] - domain[0] || 1)) * (W - LEFT - RIGHT);
  const y = (v) => TOP + (1 - (v - low + pad) / (high - low + pad * 2)) * plotHeight;
  const place = (p) => ({ x: x(p.t), y: y(p.value) });

  const placed = points.map(place);
  const dot = points.length > 20 ? 2 : 3.5;
  const last = placed.length - 1;

  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * W;
    const distance = (i) => Math.abs(placed[i].x - at);
    onPick(placed.reduce((best, _, i) => (distance(i) < distance(best) ? i : best), 0));
  };

  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      role="img"
      aria-label={said}
      className={`block w-full ${onPick ? 'cursor-pointer' : ''}`}
      onClick={onPick && pick}
    >
      {[...new Set([low, high])].map((v) => (
        <g key={v}>
          <line x1={LEFT} x2={W - RIGHT} y1={y(v)} y2={y(v)} stroke={PALETTE.border} />
          {(goal == null || Math.abs(y(v) - y(goal)) >= LABEL_GAP) && (
            <AxisText x={LEFT - 6} y={y(v) + 4}>{formatAxis(v)}</AxisText>
          )}
        </g>
      ))}
      {labels.map((l) => <AxisText key={l.text} x={x(l.t)} y={height - 4} anchor={l.anchor}>{l.text}</AxisText>)}

      {goal != null && (
        <>
          <line x1={LEFT} x2={W - RIGHT} y1={y(goal)} y2={y(goal)} stroke={TARGET_COLOR} strokeWidth="1.5" strokeDasharray="4 4" />
          <AxisText x={LEFT - 6} y={y(goal) + 4} fill={TARGET_COLOR}>{goal}</AxisText>
        </>
      )}
      {now != null && <line x1={x(now)} x2={x(now)} y1={TOP} y2={height - BOTTOM} stroke={PALETTE.textDim} strokeDasharray="2 3" />}

      <path d={line(placed)} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {projection && (
        <path d={line(projection.map(place))} fill="none" stroke={color} strokeWidth="2" strokeDasharray="5 5" strokeLinecap="round" />
      )}
      {hit && <circle cx={x(hit.t)} cy={y(hit.value)} r="6" fill={TARGET_COLOR} stroke={PALETTE.card} strokeWidth="2.5" />}

      {onPick
        ? placed.map((p, i) => i !== selected && <circle key={points[i].t} cx={p.x} cy={p.y} r={dot} fill={color} />)
        : <circle cx={placed[last].x} cy={placed[last].y} r="5" fill={color} stroke={PALETTE.card} strokeWidth="2.5" />}
      {onPick && placed[selected] && (
        <circle cx={placed[selected].x} cy={placed[selected].y} r="6" fill={PALETTE.textStrong} stroke={PALETTE.surface} strokeWidth="2.5" />
      )}
      {markers.map((m) => {
        const p = place(m);
        return (
          <rect
            key={m.t} x="-4.5" y="-4.5" width="9" height="9" transform={`translate(${p.x} ${p.y}) rotate(45)`}
            fill={PALETTE.surface} stroke={PALETTE.textStrong} strokeWidth="1.75"
          />
        );
      })}
    </svg>
  );
}
