// AI text with **bold** shown as bold. Everything stays text, so a reply can't add HTML.
export default function BoldText({ children }) {
  // Splitting on a captured group puts the bold parts at the odd positions
  return children.split(/\*\*(\S|\S.*?\S)\*\*/).map((part, i) => (
    i % 2 ? <strong key={i} className="font-semibold text-text-strong">{part}</strong> : part
  ));
}
