import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { useId } from 'react';
import { match } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelChoiceAdded, dataModelSwapped } from '@/services/data-model/data-model.utils';
import IconArrowDown from '~icons/lucide/arrow-down';
import IconArrowUp from '~icons/lucide/arrow-up';
import IconX from '~icons/lucide/x';
import { DataModelIconDot } from './data-model-icon';
import type { DataModelChoice } from '@/types/data-model.types';

interface DataModelFieldChoicesProps {
  choices: DataModelChoice[]
  draft: string
  onChange: (choices: DataModelChoice[]) => void
  onDraft: (draft: string) => void
}

export function DataModelFieldChoices({ choices: options, draft, onChange, onDraft }: DataModelFieldChoicesProps) {
  const id = useId();

  const colorLabel = (hex: string | null) => match(DATA_MODEL.colors.find((color) => color.hex.toLowerCase() === hex?.toLowerCase())?.name ?? (hex ? 'other' : 'gray'))
    .with('red', () => m.data_model_color_red())
    .with('orange', () => m.data_model_color_orange())
    .with('yellow', () => m.data_model_color_yellow())
    .with('green', () => m.data_model_color_green())
    .with('blue', () => m.data_model_color_blue())
    .with('purple', () => m.data_model_color_purple())
    .with('pink', () => m.data_model_color_pink())
    .with('other', () => m.data_model_color_other())
    .otherwise(() => m.data_model_color_gray());

  const swap = (index: number, other: number) => onChange(dataModelSwapped({
    items: options,
    index,
    other,
  }));

  const patch = (index: number, change: Partial<DataModelChoice>) => {
    onChange(options.map((option, position) => (position === index ? { ...option, ...change } : option)));
  };

  const add = () => {
    onChange(dataModelChoiceAdded({ choices: options, text: draft }));
    onDraft('');
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{m.data_model_choices()}</Label>
      {options.map((option, index) => (
        <div className="flex items-center gap-1" key={option.value}>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={(
                <Button
                  aria-label={m.data_model_choice_color({ color: colorLabel(option.color) })}
                  size="icon-sm"
                  title={m.data_model_choice_color({ color: colorLabel(option.color) })}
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
              {DATA_MODEL.colors.map(({ name, hex }) => (
                <DropdownMenuItem key={name} onClick={() => patch(index, { color: hex })}>
                  <DataModelIconDot color={hex} />
                  {colorLabel(hex)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Input
            aria-label={m.data_model_choice_name()}
            className="h-8 flex-1"
            value={option.text}
            onChange={(event) => patch(index, { text: event.target.value })}
          />
          <Button
            aria-label={m.data_model_choice_up()}
            disabled={index === 0}
            size="icon-xs"
            title={m.data_model_choice_up()}
            variant="quiet"
            onClick={() => swap(index, index - 1)}
          >
            <IconArrowUp />
          </Button>
          <Button
            aria-label={m.data_model_choice_down()}
            disabled={index === options.length - 1}
            size="icon-xs"
            title={m.data_model_choice_down()}
            variant="quiet"
            onClick={() => swap(index, index + 1)}
          >
            <IconArrowDown />
          </Button>
          <Button
            aria-label={m.data_model_choice_remove({ choice: option.text })}
            size="icon-xs"
            title={m.data_model_choice_remove({ choice: option.text })}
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
          placeholder={m.data_model_choice_add_placeholder()}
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
          {m.data_model_choice_add()}
        </Button>
      </div>
    </div>
  );
}
