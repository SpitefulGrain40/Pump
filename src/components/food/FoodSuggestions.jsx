import { StarIcon, BowlFoodIcon } from '@phosphor-icons/react';

const SOURCES = { cofid: 'UK food data', off: 'Open Food Facts', ai: 'AI estimate' };

const amount = ({ amount, unit }) => (unit === 'g' || unit === 'ml' ? `${amount}${unit}` : `${amount} ${unit}`);

function Row({ icon, name, detail, onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="w-full min-h-12 flex items-center gap-2.5 px-3.5 py-1.5 text-left hover:bg-surface-light">
      <span className="w-[18px] shrink-0 text-accent">{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm truncate">{name}</span>
        <span className="block text-xs text-text-muted">{detail}</span>
      </span>
      {children}
    </button>
  );
}

// results: { foods: food[], meals: meal[] }. library: the person's own saved foods.
export default function FoodSuggestions({ results, library, onPickFood, onPickMeal }) {
  const isSaved = (food) => library.some((saved) => saved.id === food.id);
  const { foods = [], meals = [] } = results || {};
  if (foods.length === 0 && meals.length === 0) return null;
  return (
    <div className="bg-surface border border-border rounded-xl divide-y divide-border overflow-hidden">
      {meals.map((m) => <Row key={m.id} icon={<BowlFoodIcon size={16} />} name={m.name} detail="Saved meal" onClick={() => onPickMeal(m)} />)}
      {foods.map((f) => (
        <Row
          key={f.id}
          icon={isSaved(f) && <StarIcon size={16} />}
          name={f.name}
          detail={`${isSaved(f) ? 'My foods' : SOURCES[f.source] ?? f.source}, per ${amount(f.base)}`}
          onClick={() => onPickFood(f)}
        >
          <span className="shrink-0 text-[13px] text-text-muted tabular-nums">
            <span className="text-warning">{f.calories}</span> · <span className="text-clay">{f.protein}g</span>
          </span>
        </Row>
      ))}
    </div>
  );
}
