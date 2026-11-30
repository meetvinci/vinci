import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { useId } from 'react';
import { match } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelOptionAdded, dataModelSwapped } from '@/services/data-model/data-model.utils';
import IconArrowDown from '~icons/lucide/arrow-down';
import IconArrowUp from '~icons/lucide/arrow-up';
import IconX from '~icons/lucide/x';
import { DataModelIconDot } from './data-model-icon';
import type { DataOption } from '@repo/contracts/universal';

interface DataModelFieldOptionsProps {
  options: DataOption[]
  draft: string
  onChange: (options: DataOption[]) => void
  onDraft: (draft: string) => void
}

export function DataModelFieldOptions({ options, draft, onChange, onDraft }: DataModelFieldOptionsProps) {
  const id = useId();

  const colorLabel = (color: string | undefined) => match(color)
    .with('red', () => m.data_model_color_red())
    .with('orange', () => m.data_model_color_orange())
    .with('yellow', () => m.data_model_color_yellow())
    .with('green', () => m.data_model_color_green())
    .with('blue', () => m.data_model_color_blue())
    .with('purple', () => m.data_model_color_purple())
    .with('pink', () => m.data_model_color_pink())
    .otherwise(() => m.data_model_color_gray());

  const swap = (index: number, other: number) => onChange(dataModelSwapped({
    items: options,
    index,
    other,
  }));

  const patch = (index: number, change: Partial<DataOption>) => {
    onChange(options.map((option, position) => (position === index ? { ...option, ...change } : option)));
  };

  const add = () => {
    onChange(dataModelOptionAdded({ options, label: draft }));
    onDraft('');
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{m.data_model_options()}</Label>
      {options.map((option, index) => (
        <div className="flex items-center gap-1" key={option.value}>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={(
                <Button
                  aria-label={m.data_model_option_color({ color: colorLabel(option.color) })}
                  size="icon-sm"
                  title={m.data_model_option_color({ color: colorLabel(option.color) })}
                  variant="outline"
                />
              )}
            >
              <DataModelIconDot className="size-2.5" color={option.color} />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              arrow={false}
              className="w-40"
            >
              {DATA_MODEL.colors.map((color) => (
                <DropdownMenuItem key={color} onClick={() => patch(index, { color })}>
                  <DataModelIconDot color={color} />
                  {colorLabel(color)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Input
            aria-label={m.data_model_option_name()}
            className="h-8 flex-1"
            value={option.label}
            onChange={(event) => patch(index, { label: event.target.value })}
          />
          <Button
            aria-label={m.data_model_option_up()}
            disabled={index === 0}
            size="icon-xs"
            title={m.data_model_option_up()}
            variant="quiet"
            onClick={() => swap(index, index - 1)}
          >
            <IconArrowUp />
          </Button>
          <Button
            aria-label={m.data_model_option_down()}
            disabled={index === options.length - 1}
            size="icon-xs"
            title={m.data_model_option_down()}
            variant="quiet"
            onClick={() => swap(index, index + 1)}
          >
            <IconArrowDown />
          </Button>
          <Button
            aria-label={m.data_model_option_remove({ option: option.label })}
            size="icon-xs"
            title={m.data_model_option_remove({ option: option.label })}
            variant="quiet"
            onClick={() => onChange(options.filter((_, position) => position !== index))}
          >
            <IconX />
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-1">
        <Input
          className="h-8 flex-1"
          id={id}
          placeholder={m.data_model_option_add_placeholder()}
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') {
              return;
            }

            event.preventDefault();
            add();
          }}
        />
        <Button
          disabled={draft.trim() === ''}
          size="sm"
          variant="outline"
          onClick={add}
        >
          {m.data_model_option_add()}
        </Button>
      </div>
    </div>
  );
}
