import { m } from '@repo/i18n/client';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@repo/ui/command';
import { useState } from 'react';
import { dataModelValueOptions } from '@/services/data-model/data-model.utils';
import IconCheck from '~icons/lucide/check';
import IconSettings from '~icons/lucide/settings-2';
import { DataModelFieldLink } from './data-model-field-link';
import { DataModelIconDot } from './data-model-icon';
import type * as DataModelTypes from '@/types/data-model.types';

interface DataModelOptionPickerProps {
  field: DataModelTypes.DataModelChoiceField
  value: DataModelTypes.DataModelValue | undefined
  onCommit: (commit: DataModelTypes.DataModelEntryCommit) => void
  onDone: () => void
}

export function DataModelOptionPicker({ field, value, onCommit, onDone }: DataModelOptionPickerProps) {
  const [query, setQuery] = useState('');
  const isMany = field.kind === 'multi_select';
  const needle = query.trim().toLowerCase();
  const shown = field.settings.options.filter((option) => option.label.toLowerCase().includes(needle));

  const picked = dataModelValueOptions(value);

  const pick = (option: string) => {
    const isPicked = picked.includes(option);

    if (isMany) {
      onCommit({ patch: { values: { [field.field_key]: isPicked ? picked.filter((item) => item !== option) : [...picked, option] } } });
      return;
    }

    if (!isPicked || !field.required) {
      onCommit({ patch: { values: { [field.field_key]: isPicked ? null : option } } });
    }

    onDone();
  };

  return (
    <Command value={query} onValueChange={setQuery}>
      <CommandInput placeholder={m.data_model_option_search()} />
      <CommandList>
        {shown.length === 0 ? (
          <CommandEmpty>{field.settings.options.length === 0 ? m.data_model_option_none() : m.data_model_option_no_match()}</CommandEmpty>
        ) : null}
        {shown.length > 0 ? (
          <CommandGroup>
            {shown.map((option) => (
              <CommandItem
                key={option.value}
                value={option.value}
                onClick={() => pick(option.value)}
              >
                <span className="flex size-4 shrink-0 items-center justify-center">
                  {picked.includes(option.value) ? <IconCheck className="size-4 text-foreground" /> : null}
                </span>
                <DataModelIconDot color={option.color} />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
      </CommandList>
      <div className="flex items-center justify-between gap-2 border-t px-3 py-1.5 text-xs text-muted-foreground">
        <span>{isMany ? m.data_model_picker_many() : m.data_model_picker_one()}</span>
        <DataModelFieldLink
          className="flex shrink-0 items-center gap-1 rounded-sm text-foreground outline-none hover:underline focus-visible:ring-1 focus-visible:ring-ring"
          fieldKey={field.field_key}
          tableKey={field.table_key}
        >
          <IconSettings className="size-3" />
          {m.data_model_option_edit()}
        </DataModelFieldLink>
      </div>
    </Command>
  );
}
