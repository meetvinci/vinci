import { m } from '@repo/i18n/client';
import { Textarea } from '@repo/ui/textarea';
import { useDataModelTextDraft } from '@/hooks/use-data-model-text-draft';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelValueParse, dataModelValueText } from '@/services/data-model/data-model.utils';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataField } from '@repo/contracts/universal';

interface DataModelRecordTextProps {
  entry: DataEntry
  field: DataField
  isReadOnly: boolean
  onCommit: (commit: DataModelTypes.DataModelEntryCommit) => void
}

export function DataModelRecordText({ entry, field, isReadOnly, onCommit }: DataModelRecordTextProps) {
  const draft = useDataModelTextDraft({
    initial: dataModelValueText({ kind: field.kind, value: entry.values[field.field_key] }),
    onCommit: (text) => {
      const value = dataModelValueParse({ kind: field.kind, text });

      if (value === undefined || (value === null && field.required)) {
        return false;
      }

      onCommit({ patch: { values: { [field.field_key]: value } } });

      return value !== null;
    },
  });

  const isLong = draft.text.includes('\n') || draft.text.length > DATA_MODEL.longTextMin;

  return (
    <Textarea
      aria-label={field.label}
      data-column={field.field_key}
      placeholder={field.required ? m.data_model_cell_required() : undefined}
      readOnly={isReadOnly}
      rows={1}
      value={draft.text}
      variant="quiet"
      onBlur={draft.finish}
      onChange={(event) => draft.change(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.shiftKey && !isLong) {
          event.preventDefault();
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
