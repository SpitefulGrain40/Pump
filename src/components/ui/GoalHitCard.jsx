export default function GoalHitCard({ label = 'Goal hit', value }) {
  return (
    <div className="satis-goalcard">
      <div className="satis-eyebrow">{label} ✓</div>
      <div className="satis-bignum" style={{ color: 'var(--satis-on-success)', marginTop: 4 }}>{value}</div>
    </div>
  );
}
