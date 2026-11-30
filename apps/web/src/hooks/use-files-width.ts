import { useEffect, useRef, useState } from 'react';

export function useFilesWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const node = ref.current;

    if (!node) {
      return;
    }

    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  return { ref, width };
}
