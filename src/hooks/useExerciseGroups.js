import { useLocalStorage } from './useLocalStorage';

const KEY = 'pump-exercise-groups';

// Records moved to another group by hand: { [exercise name]: group }
export function useExerciseGroups() {
  const [chosen] = useLocalStorage(KEY, {});

  // Written straight away, because Undo can be tapped after leaving Progress.
  // No group puts the exercise back where it is sorted by itself.
  const move = (name, group) => {
    const { [name]: _, ...rest } = JSON.parse(localStorage.getItem(KEY) || '{}');
    localStorage.setItem(KEY, JSON.stringify(group ? { ...rest, [name]: group } : rest));
    window.dispatchEvent(new CustomEvent('local-storage-update', { detail: { key: KEY } }));
  };

  return { chosen, move };
}
