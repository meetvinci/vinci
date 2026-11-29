import { useCallback, useState } from 'react';
import { cn } from '../lib/cn';

/** Places a popup arrow on the edge facing the anchor and turns it to point there. */
export const floatingArrowPlacement = cn(
  'data-[side=top]:bottom-0 data-[side=top]:[transform:translateY(100%)]',
  'data-[side=bottom]:top-0 data-[side=bottom]:origin-[center_0] data-[side=bottom]:[transform:rotate(180deg)]',
  'data-[side=left]:right-0 data-[side=left]:origin-top-right data-[side=left]:[transform:translateY(50%)_rotate(-90deg)_translateX(50%)]',
  'data-[side=right]:left-0 data-[side=right]:origin-top-left data-[side=right]:[transform:translateY(50%)_rotate(90deg)_translateX(-50%)]',
);

/**
 * Radix centered the arrow against the bordered popup's client box, which put it 1px before the anchor's center.
 * Popups with a 1px border keep that placement.
 */
export const floatingArrowBorderOffset = 'data-[side=bottom]:-ml-px data-[side=top]:-ml-px data-[side=left]:-mt-px data-[side=right]:-mt-px';

/** The arrow's rendered height, which the popup keeps clear of the anchor on top of its side offset. */
export function useArrowHeight(): [(node: HTMLElement | null) => void, number] {
  const [height, setHeight] = useState(0);

  const measure = useCallback((node: HTMLElement | null) => setHeight(node?.offsetHeight ?? 0), []);

  return [measure, height];
}

export function FloatingArrow({ className, ...props }: React.ComponentProps<'svg'>) {
  return (
    <svg className={cn('z-49', className)} fill="none" height="5" preserveAspectRatio="none" viewBox="0 0 30 10" width="10" {...props}>
      <path d="M0 0 C5 0 5 10 10 10 C15 10 15 0 20 0 Z" fill="currentColor" />
      <path className="stroke-border" d="M0 0 C5 0 5 10 10 10 C15 10 15 0 20 0" strokeWidth="1" />
    </svg>
  );
}
