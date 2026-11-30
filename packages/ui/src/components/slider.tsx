import { Slider as SliderPrimitive } from '@base-ui/react/slider';
import { cn } from '../lib/cn';

function Slider({ className, ...props }: SliderPrimitive.Root.Props<number>) {
  return (
    <SliderPrimitive.Root className={cn('w-full', className)} data-slot="slider" thumbAlignment="edge" {...props}>
      <SliderPrimitive.Control className="flex h-6 w-full cursor-pointer touch-none items-center select-none data-disabled:cursor-not-allowed data-disabled:opacity-50" data-slot="slider-control">
        <SliderPrimitive.Track className="relative h-1 w-full rounded-full bg-input" data-slot="slider-track">
          <SliderPrimitive.Indicator className="rounded-full bg-foreground/60" data-slot="slider-indicator" />
          <SliderPrimitive.Thumb
            aria-label={props['aria-label']}
            className="size-3.5 rounded-full border border-input bg-background shadow-sm transition-shadow outline-none has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 dark:bg-foreground"
            data-slot="slider-thumb"
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}

export { Slider };
