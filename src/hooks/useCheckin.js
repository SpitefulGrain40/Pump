import { useLocalStorage } from './useLocalStorage';
import {
  CHECKIN_KEY, DEFAULT_CHECKIN, isCheckinActive,
  startCheckin, completeCheckin, snoozeCheckin, touchCheckin, markReviewed,
} from '../utils/checkin';

export const readCheckin = () => {
  try {
    return { ...DEFAULT_CHECKIN, ...JSON.parse(localStorage.getItem(CHECKIN_KEY)) };
  } catch {
    return DEFAULT_CHECKIN;
  }
};

// Written straight away: a send or a screen change can follow immediately.
const save = (change) => {
  localStorage.setItem(CHECKIN_KEY, JSON.stringify(change(readCheckin())));
  window.dispatchEvent(new CustomEvent('local-storage-update', { detail: { key: CHECKIN_KEY } }));
};

export function useCheckin() {
  const [state] = useLocalStorage(CHECKIN_KEY, DEFAULT_CHECKIN);
  return {
    state,
    active: isCheckinActive(state),
    start: () => save((s) => startCheckin(s)),
    complete: () => save((s) => completeCheckin(s)),
    touch: () => save((s) => touchCheckin(s)),
    reviewed: () => save((s) => markReviewed(s)),
    snooze: () => save((s) => snoozeCheckin(s)),
  };
}
