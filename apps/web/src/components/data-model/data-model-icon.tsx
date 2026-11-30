import { cn } from '@repo/ui/cn';
import { match } from 'ts-pattern';
import IconBox from '~icons/lucide/box';
import IconBriefcase from '~icons/lucide/briefcase';
import IconBuilding from '~icons/lucide/building-2';
import IconCalendar from '~icons/lucide/calendar';
import IconCalendarClock from '~icons/lucide/calendar-clock';
import IconCircleDot from '~icons/lucide/circle-dot';
import IconFile from '~icons/lucide/file-text';
import IconFolder from '~icons/lucide/folder';
import IconHash from '~icons/lucide/hash';
import IconHeart from '~icons/lucide/heart';
import IconLink from '~icons/lucide/link';
import IconList from '~icons/lucide/list';
import IconMail from '~icons/lucide/mail';
import IconPin from '~icons/lucide/map-pin';
import IconPhone from '~icons/lucide/phone';
import IconReceipt from '~icons/lucide/receipt';
import IconCart from '~icons/lucide/shopping-cart';
import IconSquareCheck from '~icons/lucide/square-check';
import IconStar from '~icons/lucide/star';
import IconTag from '~icons/lucide/tag';
import IconText from '~icons/lucide/type';
import IconUser from '~icons/lucide/user';
import IconWaypoints from '~icons/lucide/waypoints';
import IconWrench from '~icons/lucide/wrench';
import type { DataModelKind } from '@/types/data-model.types';

interface DataModelIconTableProps {
  icon: string | null
  className?: string
}

export function DataModelIconTable({ icon, className }: DataModelIconTableProps) {
  return match(icon)
    .with('user', () => <IconUser aria-hidden="true" className={className} />)
    .with('building', () => <IconBuilding aria-hidden="true" className={className} />)
    .with('briefcase', () => <IconBriefcase aria-hidden="true" className={className} />)
    .with('receipt', () => <IconReceipt aria-hidden="true" className={className} />)
    .with('box', () => <IconBox aria-hidden="true" className={className} />)
    .with('tag', () => <IconTag aria-hidden="true" className={className} />)
    .with('calendar', () => <IconCalendar aria-hidden="true" className={className} />)
    .with('file', () => <IconFile aria-hidden="true" className={className} />)
    .with('star', () => <IconStar aria-hidden="true" className={className} />)
    .with('heart', () => <IconHeart aria-hidden="true" className={className} />)
    .with('pin', () => <IconPin aria-hidden="true" className={className} />)
    .with('cart', () => <IconCart aria-hidden="true" className={className} />)
    .with('phone', () => <IconPhone aria-hidden="true" className={className} />)
    .with('mail', () => <IconMail aria-hidden="true" className={className} />)
    .with('wrench', () => <IconWrench aria-hidden="true" className={className} />)
    .otherwise(() => <IconFolder aria-hidden="true" className={className} />);
}

interface DataModelIconKindProps {
  kind: DataModelKind
  className?: string
}

export function DataModelIconKind({ kind, className }: DataModelIconKindProps) {
  return match(kind)
    .with('text', () => <IconText aria-hidden="true" className={className} />)
    .with('number', () => <IconHash aria-hidden="true" className={className} />)
    .with('boolean', () => <IconSquareCheck aria-hidden="true" className={className} />)
    .with('date', () => <IconCalendar aria-hidden="true" className={className} />)
    .with('datetime', () => <IconCalendarClock aria-hidden="true" className={className} />)
    .with('url', () => <IconLink aria-hidden="true" className={className} />)
    .with('select', () => <IconCircleDot aria-hidden="true" className={className} />)
    .with('multi_select', () => <IconList aria-hidden="true" className={className} />)
    .with('relation', () => <IconWaypoints aria-hidden="true" className={className} />)
    .exhaustive();
}

interface DataModelIconDotProps {
  color: string | undefined
  className?: string
}

export function DataModelIconDot({ color, className }: DataModelIconDotProps) {
  const tone = match(color)
    .with('red', () => 'bg-red-500')
    .with('orange', () => 'bg-orange-500')
    .with('yellow', () => 'bg-yellow-500')
    .with('green', () => 'bg-green-500')
    .with('blue', () => 'bg-blue-500')
    .with('purple', () => 'bg-purple-500')
    .with('pink', () => 'bg-pink-500')
    .otherwise(() => 'bg-zinc-400');

  return <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', tone, className)} />;
}
