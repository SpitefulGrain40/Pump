// Short messages at the bottom of the screen. One at a time: a new one replaces
// the last. Shown by components/ui/ToastHost, mounted once in App.
let current = null;
let nextId = 0;
const listeners = new Set();

const set = (value) => {
  current = value;
  listeners.forEach((listener) => listener());
};

// Returns an id for hideToast.
export const showToast = (message, { onUndo } = {}) => {
  set({ id: ++nextId, message, onUndo });
  return nextId;
};

export const hideToast = (id) => {
  if (current?.id === id) set(null);
};

export const getToast = () => current;

export const subscribeToToast = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
