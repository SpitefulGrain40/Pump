// Opens one section of Settings from anywhere. App listens and does the move.
export const OPEN_SETTINGS = 'satis-open-settings';
export const openSettings = (section) => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: section }));
