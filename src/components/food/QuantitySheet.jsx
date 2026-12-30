import { useState } from 'react';
import { CheckIcon, XIcon, SpinnerGapIcon } from '@phosphor-icons/react';
import { FIELD, PANEL, PANEL_CLOSE, SQUARE, SQUARE_MAIN } from './loggerStyles';
import { explainError } from '../../utils/aiErrors';
import ErrorNotice from '../ui/ErrorNotice';
import { scaleFood, parseQuantityWord, round1 } from '../../utils/foodLibrary';

// onEstimateQuantity(description) => Promise<number> — optional AI fallback for
// when the user can't state an amount or a recognised word ("half", "3/4"...).
export default function QuantitySheet({ food, initialQuantity, onConfirm, onCancel, onEstimateQuantity }) {
  const [qty, setQty] = useState(String(initialQuantity ?? food.base.amount));
  const [describing, setDescribing] = useState(false);
  const [description, setDescription] = useState('');
  const [guessing, setGuessing] = useState(false);
  const [guessError, setGuessError] = useState(null);

  const wordMultiplier = parseQuantityWord(qty);
  const quantity = wordMultiplier != null ? round1(wordMultiplier * food.base.amount) : (parseFloat(qty) || 0);
  const scaled = scaleFood(food, quantity);
  const unitLabel = food.base.unit === 'g' || food.base.unit === 'ml' ? food.base.unit : `× ${food.base.unit}`;

  const confirm = () => {
    if (quantity <= 0) return;
    onConfirm({ name: food.name, quantity, unit: food.base.unit, ...scaled, source: food.source });
  };

  const runGuess = async () => {
    if (!description.trim() || guessing) return;
    setGuessing(true);
    setGuessError(null);
    try {
      const estimated = await onEstimateQuantity(description.trim());
      if (!estimated || estimated <= 0) throw new Error('Could not estimate that portion');
      setQty(String(estimated));
      setDescribing(false);
      setDescription('');
    } catch (err) {
      setGuessError(explainError(err, "Couldn't work out that portion. Try again, or type an amount."));
    } finally {
      setGuessing(false);
    }
  };

  const macros = [
    ['kcal', scaled.calories, 'text-warning'], ['Protein', `${scaled.protein}g`, 'text-clay'],
    ['Carbs', `${scaled.carbs}g`, 'text-text'], ['Fat', `${scaled.fat}g`, 'text-text'],
  ];

  return (
    <div className={PANEL}>
      <div className="flex items-center gap-2">
        <span className="flex-1 truncate text-[14.5px] font-medium text-text-strong" title={food.name}>{food.name}</span>
        <button type="button" onClick={onCancel} aria-label="Cancel" className={PANEL_CLOSE}><XIcon size={18} /></button>
      </div>
      <div className="flex items-center gap-2.5">
        <input
          type="text" inputMode="decimal" value={qty} autoFocus aria-label="Amount"
          placeholder="e.g. 100, half, 3/4"
          onChange={(e) => setQty(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && confirm()}
          enterKeyHint="done"
          className={`${FIELD} bg-bg! w-32`}
        />
        <span className="flex-1 text-sm text-text-muted">{unitLabel}</span>
        <button type="button" onClick={confirm} disabled={quantity <= 0} aria-label="Add this amount" className={SQUARE_MAIN}><CheckIcon size={20} /></button>
      </div>

      {onEstimateQuantity && !describing && (
        <button type="button" onClick={() => setDescribing(true)} className="min-h-11 text-[13px] text-accent">
          Not sure? Describe the portion instead
        </button>
      )}

      {describing && (
        <div className="mt-2.5">
          <div className="flex gap-2">
            <input
              type="text" aria-label="Describe the portion"
              placeholder="A big handful, a third of the pack"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && description.trim()) runGuess(); }}
              enterKeyHint="send"
              autoFocus
              disabled={guessing}
              className={`${FIELD} bg-bg! flex-1`}
            />
            <button type="button" onClick={runGuess} disabled={!description.trim() || guessing} aria-label="Estimate the amount"
              className={`${SQUARE} bg-bg border border-border-strong text-accent`}>
              {guessing ? <SpinnerGapIcon size={18} className="animate-spin" /> : <CheckIcon size={18} />}
            </button>
          </div>
          {guessError && <div className="mt-2"><ErrorNotice error={guessError} onRetry={runGuess} /></div>}
        </div>
      )}

      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
        {macros.map(([label, value, color]) => (
          <div key={label} className="bg-bg rounded-[10px] py-2">
            <div className={`font-serif text-base leading-snug ${color}`}>{value}</div>
            <div className="text-[11.5px] text-text-muted">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
