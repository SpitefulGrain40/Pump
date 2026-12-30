import { useEffect, useSyncExternalStore } from 'react';
import { getToast, hideToast, subscribeToToast } from '../../utils/toast';
import Toast from './Toast';

const SHOW_MS = 5000;

export default function ToastHost() {
  const toast = useSyncExternalStore(subscribeToToast, getToast);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => hideToast(toast.id), SHOW_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  const undo = () => {
    toast.onUndo();
    hideToast(toast.id);
  };

  return (
    <div className="satis-toasthost fixed inset-x-4 bottom-26 z-[90] flex justify-center pointer-events-none">
      <Toast key={toast.id} className="pointer-events-auto" onAction={toast.onUndo && undo}>{toast.message}</Toast>
    </div>
  );
}
