import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { ButtonLoading } from '@repo/ui/button-loading';
import { DialogFooter } from '@repo/ui/dialog';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { match, P } from 'ts-pattern';
import { dataModelFieldCreate, dataModelFieldUpdate } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelKey, dataModelOptionAdded } from '@/services/data-model/data-model.utils';
import { DataModelFieldKind } from './data-model-field-kind';
import { DataModelFieldKinds } from './data-model-field-kinds';
import { DataModelFieldOptions } from './data-model-field-options';
import { DataModelFieldRelation } from './data-model-field-relation';
import { DataModelFieldToggle } from './data-model-field-toggle';
import { DataModelProblem } from './data-model-problem';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataField, DataTableDetail } from '@repo/contracts/universal';

interface DataModelFieldEditorProps {
  table: DataTableDetail
  field?: DataField
  onClose: () => void
}

export function DataModelFieldEditor({ table, field, onClose }: DataModelFieldEditorProps) {
  const [kind, setKind] = useState<DataModelTypes.DataModelKind | null>(field?.kind ?? null);

  return match({ kind, field })
    .with({ kind: null }, () => <DataModelFieldKinds onPick={setKind} />)
    .with({ kind: 'relation', field: undefined }, () => (
      <DataModelFieldRelation
        table={table}
        onBack={() => setKind(null)}
        onClose={onClose}
      />
    ))
    .with({ kind: P.nonNullable }, (picked) => (
      <DataModelFieldEditorForm
        field={field}
        kind={picked.kind}
        table={table}
        onBack={() => setKind(null)}
        onClose={onClose}
      />
    ))
    .exhaustive();
}

interface DataModelFieldEditorFormProps {
  table: DataTableDetail
  kind: DataModelTypes.DataModelKind
  field?: DataField
  onBack: () => void
  onClose: () => void
}

function DataModelFieldEditorForm({ table, kind, field, onBack, onClose }: DataModelFieldEditorFormProps) {
  const id = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState(field?.label ?? '');
  const [isRequired, setIsRequired] = useState(field?.required ?? false);
  const [isUnique, setIsUnique] = useState(field?.unique ?? false);

  const before = match(field)
    .with({ kind: P.union('select', 'multi_select') }, ({ settings }) => settings.options)
    .otherwise(() => []);

  const [options, setOptions] = useState(before);
  const [option, setOption] = useState('');

  useEffect(() => nameInput.current?.focus(), []);

  const mutation = { meta: { invalidates: [[...DATA_MODEL.queryKey]] }, onSuccess: onClose };
  const create = useMutation({ mutationFn: dataModelFieldCreate, ...mutation });
  const update = useMutation({ mutationFn: dataModelFieldUpdate, ...mutation });
  const isPending = create.isPending || update.isPending;
  const error = create.error ?? update.error;
  const name = label.trim();
  const isChoice = kind === 'select' || kind === 'multi_select';
  const canBeUnique = match(kind).with('text', 'number', 'date', 'datetime', 'url', () => true).otherwise(() => false);

  const save = () => {
    const after = dataModelOptionAdded({ options, label: option }).map((item) => ({ ...item, label: item.label.trim() || item.value }));

    const input: DataModelTypes.DataModelFieldInput = {
      label: name,
      required: isRequired,
      unique: canBeUnique ? isUnique : undefined,
      settings: isChoice ? { options: after } : undefined,
    };

    if (field) {
      update.mutate({
        tableKey: table.table_key,
        fieldKey: field.field_key,
        label: name === field.label ? undefined : name,
        required: isRequired === field.required ? undefined : isRequired,
        unique: !canBeUnique || isUnique === field.unique ? undefined : isUnique,
        options: !isChoice || JSON.stringify(after) === JSON.stringify(before) ? undefined : { before, after },
      });
      return;
    }

    create.mutate({
      tableKey: table.table_key,
      field_key: dataModelKey({
        label: name,
        taken: table.fields.map((item) => item.field_key),
        fallback: 'field',
      }),
      kind,
      ...input,
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();

        if (name !== '') {
          save();
        }
      }}
    >
      <DataModelFieldKind kind={kind} onChange={field ? undefined : onBack} />
      <fieldset className="flex flex-col gap-4" disabled={isPending}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-label`}>{m.data_model_field_name()}</Label>
          <Input
            required
            autoComplete="off"
            id={`${id}-label`}
            maxLength={DATA_MODEL.nameMax}
            ref={nameInput}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
        </div>
        {isChoice ? (
          <DataModelFieldOptions
            draft={option}
            options={options}
            onChange={setOptions}
            onDraft={setOption}
          />
        ) : null}
        <DataModelFieldToggle
          hint={m.data_model_field_required_hint()}
          isChecked={isRequired}
          label={m.data_model_field_required()}
          onChange={setIsRequired}
        />
        {canBeUnique ? (
          <DataModelFieldToggle
            hint={m.data_model_field_unique_hint()}
            isChecked={isUnique}
            label={m.data_model_field_unique()}
            onChange={setIsUnique}
          />
        ) : null}
      </fieldset>
      {error ? (
        <DataModelProblem
          error={error}
          failed={field ? m.data_model_field_save_failed() : m.data_model_field_create_failed()}
          variant="inline"
        />
      ) : null}
      <DialogFooter>
        <Button
          disabled={isPending}
          variant="outline"
          onClick={onClose}
        >{m.ui_cancel()}</Button>
        <ButtonLoading
          disabled={name === ''}
          loading={isPending}
          type="submit"
        >{field ? m.data_model_save() : m.data_model_field_create()}</ButtonLoading>
      </DialogFooter>
    </form>
  );
}
