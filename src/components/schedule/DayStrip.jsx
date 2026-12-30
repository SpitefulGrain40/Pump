import { useEffect, useRef } from 'react';
import { CheckIcon } from '@phosphor-icons/react';
import DayTile from '../ui/DayTile';
import { usePop } from '../ui/usePop';

function StripDay({ tile, chosen, onClick }) {
  const pop = usePop(tile.done);
  return (
    <div data-selected={chosen || undefined} className={`relative shrink-0 transition-[width] ${chosen ? 'w-15' : 'w-12'}`}>
      <DayTile {...tile} aria-pressed={chosen} onClick={onClick} className={`h-[74px] ${chosen ? 'ring-2 ring-accent' : ''}`} />
      {tile.done && (
        <span className={`absolute inset-x-0 bottom-1.5 mx-auto w-[24px] h-[24px] rounded-full bg-scrim border border-success text-success flex items-center justify-center pointer-events-none ${pop ? 'satis-popcheck' : ''}`}>
          <CheckIcon size={13} weight="bold" />
        </span>
      )}
    </div>
  );
}

// Sideways-scrolling row of days that keeps the chosen one in the middle.
export default function DayStrip({ days, selected, onSelect }) {
  const strip = useRef(null);
  const placed = useRef(false);

  useEffect(() => {
    const tile = strip.current.querySelector('[data-selected]');
    if (!tile) return;
    const still = !placed.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    strip.current.scrollTo({ left: tile.offsetLeft - (strip.current.clientWidth - tile.clientWidth) / 2, behavior: still ? 'auto' : 'smooth' });
    placed.current = true;
  }, [selected]);

  return (
    <div ref={strip} className="relative -mx-5 px-5 py-2 flex gap-2 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
      {days.map(({ dateStr, tile }) => (
        <StripDay key={dateStr} tile={tile} chosen={dateStr === selected} onClick={() => onSelect(dateStr)} />
      ))}
    </div>
  );
}
