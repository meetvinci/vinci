import { m } from '@repo/i18n/client';
import { Input } from '@repo/ui/input';
import { useDataModelTextDraft } from '@/hooks/use-data-model-text-draft';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry } from '@repo/contracts/universal';

interface DataModelRecordNameProps {
  entry: DataEntry
  isReadOnly: boolean
  onCommit: (commit: DataModelTypes.DataModelEntryCommit) => void
}

export function DataModelRecordName({ entry, isReadOnly, onCommit }: DataModelRecordNameProps) {
  const draft = useDataModelTextDraft({
    initial: entry.name,
    onCommit: (text) => {
      const name = text.trim();

      if (name === '') {
        return false;
      }

      if (name !== entry.name) {
        onCommit({ patch: { name } });
      }

      return name === text;
    },
  });

  return (
    <Input
      aria-label={m.data_model_name()}
      autoComplete="off"
      maxLength={DATA_MODEL.nameMax}
      placeholder={m.data_model_entry_name_placeholder()}
      readOnly={isReadOnly}
      value={draft.text}
      variant="title"
      onBlur={draft.finish}
      onChange={(event) => draft.change(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }

        if (event.key === 'Escape') {
          draft.cancel();
          event.currentTarget.blur();
        }
      }}
    />
  );
}
