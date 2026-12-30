export default function Toast({ children, actionLabel = 'Undo', onAction, className }) {
  return (
    <div className={['satis-toast', onAction && 'satis-toast--action', className].filter(Boolean).join(' ')} role="status">
      <span>{children}</span>
      {onAction && <button type="button" className="satis-toast__action" onClick={onAction}>{actionLabel}</button>}
    </div>
  );
}
