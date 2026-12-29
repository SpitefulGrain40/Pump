import { isProposalOpen } from '../utils/checkin';

const CLOSED = { applied: 'Applied', dismissed: 'Not applied', replaced: 'Replaced by a newer suggestion' };

// Changes Coach suggested in a check-in, waiting for the user.
export default function ProposalCard({ proposal, disabled, onAnswer }) {
  return (
    <div className="mt-3 pt-3 border-t border-border text-sm">
      <p className="font-medium mb-1">Suggested changes</p>
      <ul className="space-y-1 mb-3">
        {proposal.lines.map((line, i) => <li key={i}>{line}</li>)}
      </ul>
      {isProposalOpen(proposal) ? (
        <div className="flex gap-2">
          <button onClick={() => onAnswer(true)} disabled={disabled} className="flex-1 bg-accent text-bg py-2 rounded-lg font-medium disabled:opacity-50">
            Apply
          </button>
          <button onClick={() => onAnswer(false)} disabled={disabled} className="px-4 py-2 rounded-lg bg-surface-light text-text-muted disabled:opacity-50">
            Not now
          </button>
        </div>
      ) : (
        <p className="text-xs text-text-muted">{CLOSED[proposal.status] ?? 'Expired'}</p>
      )}
    </div>
  );
}
