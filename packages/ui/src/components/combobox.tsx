import { useState } from 'react';
import IconCheck from '~icons/lucide/check';
import IconChevronDown from '~icons/lucide/chevron-down';
import { cn } from '../lib/cn';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './command';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import type { ReactNode } from 'react';

export interface ComboboxOption {
  value: string
  label: string
  icon?: ReactNode
}

export interface ComboboxGroup {
  label?: string
  options: ComboboxOption[]
}

interface ComboboxProps {
  value: string
  groups: ComboboxGroup[]
  onValueChange: (value: string) => void
  placeholder: string
  'aria-label': string
  search?: { placeholder: string; empty: string }
  disabled?: boolean
  className?: string
}

export function Combobox({ value, groups, onValueChange, placeholder, search, disabled, className, ...props }: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = groups.flatMap((group) => group.options).find((option) => option.value === value);
  const needle = query.trim().toLowerCase();

  const shown = groups
    .map((group) => ({ ...group, options: group.options.filter((option) => `${option.label} ${group.label ?? ''}`.toLowerCase().includes(needle)) }))
    .filter((group) => group.options.length > 0);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    setQuery('');
  };

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        aria-label={props['aria-label']}
        className={cn(
          'flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm whitespace-nowrap shadow-xs outline-none',
          'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30',
          '[&_svg]:pointer-events-none [&_svg]:shrink-0',
          className,
        )}
        disabled={disabled}
      >
        <span className={cn('flex min-w-0 items-center gap-2', !selected && 'text-muted-foreground')}>
          {selected?.icon}
          <span className="truncate">{selected?.label ?? placeholder}</span>
        </span>
        <IconChevronDown className="size-4 opacity-50" />
      </PopoverTrigger>
      <PopoverContent align="start" arrow={false} className="w-(--anchor-width) min-w-56 p-0">
        <Command value={query} onValueChange={setQuery}>
          {search ? <CommandInput placeholder={search.placeholder} /> : null}
          <CommandList>
            {search && shown.length === 0 ? <CommandEmpty>{search.empty}</CommandEmpty> : null}
            {shown.map((group) => (
              <CommandGroup heading={group.label} key={group.label ?? group.options[0]?.value}>
                {group.options.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    onClick={() => {
                      onValueChange(option.value);
                      changeOpen(false);
                    }}
                  >
                    {option.icon}
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    <IconCheck className={cn('size-4', option.value === value ? 'opacity-100' : 'opacity-0')} />
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
