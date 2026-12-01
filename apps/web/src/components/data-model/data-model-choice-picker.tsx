import { m } from '@repo/i18n/client';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@repo/ui/command';
import { useState } from 'react';
import { dataModelChoices, dataModelKind, dataModelValueList } from '@/services/data-model/data-model.utils';
import IconCheck from '~icons/lucide/check';
import IconSettings from '~icons/lucide/settings-2';
import { DataModelFieldLink } from './data-model-field-link';
import { DataModelIconDot } from './data-model-icon';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataField } from '@repo/contracts/universal';

interface DataModelChoicePickerProps {
  field: DataField
  value: DataModelTypes.DataModelValue | undefined
  onCommit: (data: DataModelTypes.DataModelEntryData) => void
  onDone: () => void
}

export function DataModelChoicePicker({ field, value, onCommit, onDone }: DataModelChoicePickerProps) {
  const [query, setQuery] = useState('');
  const isMany = dataModelKind(field) === 'multi_select';
  const needle = query.trim().toLowerCase();
  const choices = dataModelChoices(field);
  const shown = choices.filter((choice) => choice.text.toLowerCase().includes(needle));
  const picked = dataModelValueList(value);

  const pick = (choice: string) => {
    const isPicked = picked.includes(choice);

    if (isMany) {
      onCommit({ [field.field]: isPicked ? picked.filter((item) => item !== choice) : [...picked, choice] });
      return;
    }

    if (!isPicked || field.schema?.is_nullable !== false) {
      onCommit({ [field.field]: isPicked ? null : choice });
    }

    onDone();
  };

  return (
    <Command value={query} onValueChange={setQuery}>
      <CommandInput placeholder={m.data_model_choice_search()} />
      <CommandList>
        {shown.length === 0 ? (
          <CommandEmpty>{choices.length === 0 ? m.data_model_choice_none() : m.data_model_choice_no_match()}</CommandEmpty>
        ) : null}
        {shown.length > 0 ? (
          <CommandGroup>
            {shown.map((choice) => (
              <CommandItem
                key={choice.value}
                value={choice.value}
                onClick={() => pick(choice.value)}
              >
                <span className="flex size-4 shrink-0 items-center justify-center">
                  {picked.includes(choice.value) ? <IconCheck className="size-4 text-foreground" /> : null}
                </span>
                <DataModelIconDot color={choice.color} />
                <span className="min-w-0 flex-1 truncate">{choice.text}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
      </CommandList>
      <div className="flex items-center justify-between gap-2 border-t px-3 py-1.5 text-xs text-muted-foreground">
        <span>{isMany ? m.data_model_picker_many() : m.data_model_picker_one()}</span>
        <DataModelFieldLink
          className="flex shrink-0 items-center gap-1 rounded-sm text-foreground outline-none hover:underline focus-visible:ring-1 focus-visible:ring-ring"
          fieldKey={field.field}
          tableKey={field.table}
        >
          <IconSettings className="size-3" />
          {m.data_model_choice_edit()}
        </DataModelFieldLink>
      </div>
    </Command>
  );
}
