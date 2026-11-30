import { useEffect, useRef, useState } from 'react';

export function useFilesSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [isSeen, setIsSeen] = useState(false);

  useEffect(() => {
    const node = ref.current;

    if (!node) {
      return;
    }

    const margin = '600px 0px';
    const observer = new IntersectionObserver((entries) => setIsSeen(entries.at(-1)?.isIntersecting ?? false), { rootMargin: margin, scrollMargin: margin });

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  return { ref, isSeen };
}
