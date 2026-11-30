import { m } from '@repo/i18n/client';
import { getLocale } from '@repo/i18n/runtime';
import { Button } from '@repo/ui/button';
import { ButtonLoading } from '@repo/ui/button-loading';
import { Input } from '@repo/ui/input';
import { useEffect, useRef } from 'react';
import { useDataModelEntryDraft } from '@/hooks/use-data-model-entry-draft';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelReverseField } from '@/services/data-model/data-model.utils';
import { DataModelProblem } from './data-model-problem';
import { DataModelRecordFields } from './data-model-record-fields';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataEntry, DataTableDetail } from '@repo/contracts/universal';

interface DataModelRecordCreateProps {
  holder: DataEntry
  field: DataModelTypes.DataModelRelationField
  target: DataTableDetail
  view: DataModelTypes.DataModelRecordView
  onClose: () => void
}

export function DataModelRecordCreate({ holder, field, target, view, onClose }: DataModelRecordCreateProps) {
  const name = useRef<HTMLInputElement>(null);
  const reverse = dataModelReverseField({ field, target });
  const required = target.fields.filter((candidate) => candidate.required && candidate.field_key !== reverse?.field_key);

  const draft = useDataModelEntryDraft({
    table: target,
    link: { entry: holder, field },
    onCreated: () => {
      draft.start();
      name.current?.focus();
    },
  });

  useEffect(() => name.current?.focus(), []);

  if (!draft.entry) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-md border p-2">
      <Input
        aria-label={m.data_model_name()}
        autoComplete="off"
        className="h-8"
        disabled={draft.isSaving}
        maxLength={DATA_MODEL.nameMax}
        placeholder={m.data_model_entry_name_placeholder()}
        ref={name}
        value={draft.entry.name}
        onChange={(event) => draft.commit({ patch: { name: event.target.value } })}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            draft.save();
          }

          if (event.key === 'Escape') {
            onClose();
          }
        }}
      />
      {required.length > 0 ? (
        <DataModelRecordFields
          entry={draft.entry}
          fields={required}
          hasFieldLinks={false}
          isReadOnly={draft.isSaving}
          view={view}
          onCommit={draft.commit}
        />
      ) : null}
      {draft.error ? (
        <DataModelProblem
          error={draft.error}
          failed={m.data_model_entry_create_failed({ name: draft.entry.name })}
          variant="inline"
        />
      ) : null}
      <div className="flex items-center gap-1.5">
        <span className="min-w-0 flex-1 text-xs text-foreground">
          {draft.missing.length > 0
            ? m.data_model_draft_missing({ fields: new Intl.ListFormat(getLocale(), { type: 'conjunction' }).format(draft.missing.map((missing) => missing.label)) })
            : null}
        </span>
        <Button
          size="xs"
          variant="quiet"
          onClick={onClose}
        >{m.ui_cancel()}</Button>
        <ButtonLoading
          disabled={draft.entry.name.trim() === '' || draft.isSaving}
          loading={draft.isSaving}
          size="xs"
          variant="default"
          onClick={() => draft.save()}
        >{m.data_model_record_create_submit()}</ButtonLoading>
      </div>
    </div>
  );
}
