import { useSyncExternalStore } from 'react';

export function useFilesStored(key: string) {
  const stored = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener('storage', onStoreChange);

      return () => window.removeEventListener('storage', onStoreChange);
    },
    () => localStorage.getItem(key),
    () => null,
  );

  function save(next: string) {
    localStorage.setItem(key, next);
    window.dispatchEvent(new StorageEvent('storage', { key }));
  }

  return { stored, save };
}
