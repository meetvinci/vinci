import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { ButtonLoading } from '@repo/ui/button-loading';
import { DialogFooter } from '@repo/ui/dialog';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Textarea } from '@repo/ui/textarea';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelFieldBody, dataModelFieldChanges, dataModelFieldDraft, dataModelFieldHasColumn } from '@/services/data-model/data-model-field.utils';
import { dataModelRelationChanges, dataModelRelationInfo } from '@/services/data-model/data-model-relation.utils';
import { dataModelValueDefaultParse } from '@/services/data-model/data-model-value.utils';
import { dataModelFieldCreate, dataModelFieldUpdate, dataModelRelationUpdate, dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelChoiceAdded, dataModelIsRelation, dataModelKind, dataModelProblemPath } from '@/services/data-model/data-model.utils';
import { DataModelFieldChoices } from './data-model-field-choices';
import { DataModelFieldColumn } from './data-model-field-column';
import { DataModelFieldKind } from './data-model-field-kind';
import { DataModelFieldKinds } from './data-model-field-kinds';
import { DataModelFieldRelation } from './data-model-field-relation';
import { DataModelFieldRelationSettings } from './data-model-field-relation-settings';
import { DataModelFieldToggle } from './data-model-field-toggle';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataField, DataTable } from '@repo/contracts/universal';

interface DataModelFieldEditorProps {
  table: DataTable
  field?: DataField
  onClose: () => void
}

export function DataModelFieldEditor({ table, field, onClose }: DataModelFieldEditorProps) {
  const [kind, setKind] = useState<DataModelTypes.DataModelKind | null>(field ? dataModelKind(field) : null);

  if (kind === null) {
    return <DataModelFieldKinds onPick={setKind} />;
  }

  if (!field && dataModelIsRelation(kind)) {
    return (
      <DataModelFieldRelation
        kind={kind}
        table={table}
        onBack={() => setKind(null)}
        onClose={onClose}
      />
    );
  }

  return (
    <DataModelFieldEditorForm
      field={field}
      kind={kind}
      table={table}
      onBack={field ? undefined : () => setKind(null)}
      onClose={onClose}
    />
  );
}

const DATA_MODEL_FIELD_PATHS = ['field', 'meta.translations', 'meta.options', 'schema.is_nullable', 'schema.is_unique', 'schema.default_value', 'schema.max_length', 'schema.on_delete'];

interface DataModelFieldEditorFormProps {
  table: DataTable
  kind: DataModelTypes.DataModelKind
  field?: DataField
  onBack?: () => void
  onClose: () => void
}

function DataModelFieldEditorForm({ table, kind, field, onBack, onClose }: DataModelFieldEditorFormProps) {
  const id = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const initial = dataModelFieldDraft(field);
  const [draft, setDraft] = useState(initial);
  const [choice, setChoice] = useState('');

  useEffect(() => nameInput.current?.focus(), []);

  const schema = useQuery(dataModelSchemaQuery());

  const info = field && dataModelIsRelation(kind) ? dataModelRelationInfo({
    field,
    tables: schema.data?.tables ?? [],
    relations: schema.data?.relations ?? [],
  }) : undefined;

  const [relation, setRelation] = useState(info?.settings);
  const mutation = { meta: { invalidates: [[...DATA_MODEL.queryKey]] }, onSuccess: onClose };
  const create = useMutation({ mutationFn: dataModelFieldCreate, ...mutation });

  const update = useMutation({
    mutationFn: async ({ changes, links }: { changes: DataModelTypes.DataModelFieldUpdate; links: DataModelTypes.DataModelRelationUpdate | undefined }) => {
      if (changes.schema || changes.meta) {
        await dataModelFieldUpdate(changes);
      }

      if (links) {
        await dataModelRelationUpdate(links);
      }
    },
    ...mutation,
  });

  const isPending = create.isPending || update.isPending;
  const error = create.error ?? update.error;
  const path = dataModelProblemPath(error);
  const isChoice = kind === 'select' || kind === 'multi_select';

  const isValid = draft.name.trim() !== ''
    && dataModelValueDefaultParse({ kind, text: draft.column.defaultText }) !== undefined
    && !(relation?.hasReverse === true && info?.settings.hasReverse === false && relation.reverseName.trim() === '');

  const failed = field ? m.data_model_field_save_failed() : m.data_model_field_create_failed();
  const change = (next: Partial<DataModelTypes.DataModelFieldDraft>) => setDraft((current) => ({ ...current, ...next }));

  const problemAt = (prefix: string) => (error && path.startsWith(prefix) ? (
    <DataProblem
      error={error}
      failed={failed}
      variant="inline"
    />
  ) : null);

  const save = () => {
    const choices = dataModelChoiceAdded({ choices: draft.choices, text: choice }).map((item) => ({ ...item, text: item.text.trim() || item.value }));
    const next = { ...draft, name: draft.name.trim(), choices };

    if (field) {
      update.mutate({
        changes: {
          tableKey: table.table,
          fieldKey: field.field,
          ...dataModelFieldChanges({
            field,
            kind,
            draft: next,
            initial,
          }),
        },
        links: info && relation ? dataModelRelationChanges({ info, draft: { ...relation, reverseName: relation.reverseName.trim() } }) : undefined,
      });

      return;
    }

    create.mutate({
      tableKey: table.table,
      body: dataModelFieldBody({
        table,
        kind,
        draft: next,
      }),
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();

        if (isValid) {
          save();
        }
      }}
    >
      <DataModelFieldKind kind={kind} onChange={onBack} />
      <fieldset className="flex flex-col gap-4" disabled={isPending}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-name`}>{m.data_model_field_name()}</Label>
          <Input
            required
            autoComplete="off"
            id={`${id}-name`}
            maxLength={DATA_MODEL.nameMax}
            ref={nameInput}
            value={draft.name}
            onChange={(event) => change({ name: event.target.value })}
          />
          {field ? <p className="font-mono text-xs text-muted-foreground">{field.field}</p> : null}
          {problemAt('field')}
          {problemAt('meta.translations')}
        </div>
        {isChoice ? (
          <>
            <DataModelFieldChoices
              choices={draft.choices}
              draft={choice}
              onChange={(choices) => change({ choices })}
              onDraft={setChoice}
            />
            {problemAt('meta.options')}
          </>
        ) : null}
        {field && info && relation ? (
          <DataModelFieldRelationSettings
            field={field}
            info={info}
            problem={problemAt}
            settings={relation}
            table={table}
            onChange={setRelation}
          />
        ) : null}
        {dataModelFieldHasColumn(field, kind) ? (
          <DataModelFieldColumn
            column={draft.column}
            kind={kind}
            problemAt={problemAt}
            onChange={(column) => change({ column })}
          />
        ) : null}
        {dataModelValueDefaultParse({ kind, text: draft.column.defaultText }) === undefined ? (
          <p className="text-xs text-foreground" role="alert">{m.data_model_field_default_invalid()}</p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-note`}>{m.data_model_note()}</Label>
          <Textarea
            id={`${id}-note`}
            placeholder={m.data_model_field_note_placeholder()}
            rows={2}
            value={draft.note}
            onChange={(event) => change({ note: event.target.value })}
          />
        </div>
        {field?.schema?.is_primary_key === true ? null : (
          <DataModelFieldToggle
            hint={m.data_model_field_hidden_hint()}
            isChecked={draft.isHidden}
            label={m.data_model_field_hidden()}
            onChange={(isHidden) => change({ isHidden })}
          />
        )}
        <DataModelFieldToggle
          hint={m.data_model_field_readonly_hint()}
          isChecked={draft.isReadOnly}
          label={m.data_model_field_readonly()}
          onChange={(isReadOnly) => change({ isReadOnly })}
        />
      </fieldset>
      {error && !DATA_MODEL_FIELD_PATHS.some((prefix) => path.startsWith(prefix)) ? (
        <DataProblem
          error={error}
          failed={failed}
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
          disabled={!isValid}
          loading={isPending}
          type="submit"
        >{field ? m.data_model_save() : m.data_model_field_create()}</ButtonLoading>
      </DialogFooter>
    </form>
  );
}
