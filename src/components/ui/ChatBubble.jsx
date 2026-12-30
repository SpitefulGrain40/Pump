export default function ChatBubble({ from = 'assistant', state, children, className }) {
  const user = from === 'user';
  const bubble = ['satis-bubble', user && 'satis-bubble--user', state && `satis-bubble--${state}`, className].filter(Boolean).join(' ');
  return (
    <div className={user ? 'satis-bubble-row satis-bubble-row--user' : 'satis-bubble-row'}>
      <div className={bubble}>{children}</div>
    </div>
  );
}
