import IntakeRing from './IntakeRing';

export default function IntakePanel({ title = "Today's intake", items = [], children, className }) {
  return (
    <section className={['satis-intake', className].filter(Boolean).join(' ')}>
      <div className="satis-eyebrow">{title}</div>
      <div className="satis-intake__rings">
        {items.map((item) => <IntakeRing key={item.label} {...item} />)}
      </div>
      {children}
    </section>
  );
}
