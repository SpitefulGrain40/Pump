import { useState } from 'react';
import { CaretDownIcon, CaretRightIcon, CheckCircleIcon, LinkSimpleIcon } from '@phosphor-icons/react';
import ChatBubble from '../ui/ChatBubble';
import ProposalCard from './ProposalCard';

// The text of a page the user linked to, folded away under its address
function LinkContent({ url, content }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2 rounded-lg overflow-hidden bg-bg/40 font-sans text-xs">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full min-h-11 flex items-center gap-2 px-3 text-left">
        {open ? <CaretDownIcon size={14} className="shrink-0" /> : <CaretRightIcon size={14} className="shrink-0" />}
        <LinkSimpleIcon size={14} className="shrink-0" />
        <span className="truncate flex-1">{url}</span>
      </button>
      {open && <div className="px-3 pb-3 max-h-48 overflow-y-auto whitespace-pre-wrap">{content}</div>}
    </div>
  );
}

// Separate what the user typed from the page text added to it when sending
function splitLinks(content) {
  const linkBlock = /\n\n---\n\*\*Content from (https?:\/\/[^*]+):\*\*\n([\s\S]*?)\n---/g;
  const parts = [];
  let end = 0;
  for (const match of content.matchAll(linkBlock)) {
    if (match.index > end) parts.push({ text: content.slice(end, match.index) });
    parts.push({ url: match[1], text: match[2] });
    end = match.index + match[0].length;
  }
  if (end < content.length) parts.push({ text: content.slice(end) });
  return parts;
}

function CoachLine({ line }) {
  // Something Coach did: logged a meal, moved the schedule and so on
  if (line.startsWith('✓')) {
    return (
      <div className="mt-2 first:mt-0 flex gap-1.5 font-sans text-[13px] text-success">
        <CheckCircleIcon size={16} weight="fill" className="shrink-0 mt-0.5" />
        <span className="min-w-0">{line.slice(1).trim()}</span>
      </div>
    );
  }
  if (line.startsWith('|')) return <div className="font-mono text-xs overflow-x-auto">{line}</div>;
  if (line.startsWith('- ')) return <div className="ml-2">• {line.slice(2)}</div>;
  if (line.startsWith('## ')) return <div className="font-semibold text-text-strong mt-3 first:mt-0 mb-1">{line.slice(3)}</div>;
  if (line.startsWith('**') && line.endsWith('**')) return <div className="font-semibold text-text-strong">{line.slice(2, -2)}</div>;
  return <div>{line || <br />}</div>;
}

export default function ChatMessage({ message, disabled, onAnswerProposal }) {
  return (
    <ChatBubble from={message.role}>
      {message.image && <img src={message.image} alt="Attached" className="max-w-full max-h-48 mb-2 rounded-lg object-cover" />}
      <div className="whitespace-pre-wrap">
        {message.role === 'user'
          ? splitLinks(message.content).map((part, i) => (part.url ? <LinkContent key={i} url={part.url} content={part.text} /> : <span key={i}>{part.text}</span>))
          : message.content.split('\n').map((line, i) => <CoachLine key={i} line={line} />)}
      </div>
      {message.proposal && <ProposalCard proposal={message.proposal} disabled={disabled} onAnswer={onAnswerProposal} />}
    </ChatBubble>
  );
}
