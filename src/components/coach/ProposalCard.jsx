import { isProposalOpen } from '../../utils/checkin';
import Button from '../ui/Button';

const CLOSED = { applied: 'Applied', dismissed: 'Not applied', replaced: 'Replaced by a newer suggestion' };

// Changes Coach suggested in a check-in, waiting for the user.
export default function ProposalCard({ proposal, disabled, onAnswer }) {
  return (
    <div className="mt-3 p-3.5 rounded-[13px] bg-bg border border-(--satis-border-forest)">
      <p className="mb-2 text-[15px] text-text-strong">Suggested changes</p>
      <ul className="space-y-1.5 mb-3 text-[13px]">
        {proposal.lines.map((line, i) => <li key={i}>{line}</li>)}
      </ul>
      {isProposalOpen(proposal) ? (
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => onAnswer(true)} disabled={disabled}>Apply</Button>
          <Button variant="secondary" onClick={() => onAnswer(false)} disabled={disabled}>Not now</Button>
        </div>
      ) : (
        <p className="font-sans text-xs text-text-muted">{CLOSED[proposal.status] ?? 'Expired'}</p>
      )}
    </div>
  );
}
