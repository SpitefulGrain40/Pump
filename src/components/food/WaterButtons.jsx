import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import Chip from '../ui/Chip';

// The invisible edge above and below keeps a 44px tap area
const TAP = 'relative before:absolute before:-inset-y-2 before:inset-x-0';

export default function WaterButtons({ water }) {
  return (
    <span className="flex items-center gap-2">
      {water.canUndo && (
        <button type="button" onClick={water.undo} aria-label="Undo last drink" className={`${TAP} flex items-center gap-1 px-1.5 text-xs font-semibold text-text-muted`}>
          <ArrowCounterClockwiseIcon size={14} />Undo
        </button>
      )}
      {[250, 500].map((ml) => (
        <Chip key={ml} variant="action" className={`${TAP} whitespace-nowrap`} aria-label={`Add ${ml} ml of water`} onClick={() => water.add(ml)}>+{ml} ml</Chip>
      ))}
    </span>
  );
}
