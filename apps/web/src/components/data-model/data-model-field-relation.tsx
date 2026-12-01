import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { ButtonLoading } from '@repo/ui/button-loading';
import { DialogFooter } from '@repo/ui/dialog';
import { Input } from '@repo/ui/input';
import { Label, LabelDescription } from '@repo/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/select';
import { Skeleton } from '@repo/ui/skeleton';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { match } from 'ts-pattern';
import { DataProblem } from '@/components/data/data-problem';
import { dataModelRelationBody, dataModelRelationIsDeclared } from '@/services/data-model/data-model-relation.utils';
import { dataModelRelationCreate, dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelTableName, dataModelTables } from '@/services/data-model/data-model.utils';
import { DataModelFieldKind } from './data-model-field-kind';
import { DataModelFieldToggle } from './data-model-field-toggle';
import type * as DataModelTypes from '@/types/data-model.types';
import type { DataTable } from '@repo/contracts/universal';

interface DataModelFieldRelationProps {
  table: DataTable
  kind: DataModelTypes.DataModelRelationKind
  onBack: () => void
  onClose: () => void
}

export function DataModelFieldRelation({ table, kind, onBack, onClose }: DataModelFieldRelationProps) {
  const id = useId();
  const schema = useQuery(dataModelSchemaQuery());
  const tables = schema.data?.tables ?? [];
  const [typed, setTyped] = useState<Partial<DataModelTypes.DataModelRelationDraft>>({});

  const create = useMutation({
    mutationFn: dataModelRelationCreate,
    meta: { invalidates: [[...DATA_MODEL.queryKey]] },
    onSuccess: onClose,
  });

  const users = kind === 'list' ? [] : tables.filter((item) => dataModelRelationIsDeclared(item.table));
  const choices = [...dataModelTables(tables), ...users];
  const target = choices.find((item) => item.table === typed.target) ?? choices.find((item) => item.table !== table.table) ?? choices.at(0);
  const isDeclared = target ? dataModelRelationIsDeclared(target.table) : false;
  const here = { one: dataModelTableName({ table, isPlural: false }), many: dataModelTableName({ table, isPlural: true }) };
  const there = target ? { one: dataModelTableName({ table: target, isPlural: false }), many: dataModelTableName({ table: target, isPlural: true }) } : here;

  const draft: DataModelTypes.DataModelRelationDraft = {
    kind,
    target: target?.table ?? '',
    name: typed.name ?? (kind === 'link' ? there.one : there.many),
    hasReverse: !isDeclared && (kind === 'list' || typed.hasReverse !== false),
    reverseName: typed.reverseName ?? (kind === 'list' ? here.one : here.many),
    isRequired: kind === 'link' && typed.isRequired === true,
  };

  const change = (next: Partial<DataModelTypes.DataModelRelationDraft>) => setTyped((current) => ({ ...current, ...next }));
  const isValid = target !== undefined && draft.name.trim() !== '' && (!draft.hasReverse || draft.reverseName.trim() !== '');

  const summary = match(kind)
    .with('link', () => [
      m.data_model_relation_sentence_link({ from: here.one, to: there.one }),
      draft.hasReverse ? m.data_model_relation_sentence_reverse_list({
        from: there.one,
        to: here.many,
        field: draft.reverseName.trim(),
      }) : null,
    ])
    .with('list', () => [
      m.data_model_relation_sentence_list({
        from: here.one,
        to: there.many,
        field: draft.name.trim(),
      }),
      m.data_model_relation_sentence_list_back({
        from: there.one,
        to: here.one,
        field: draft.reverseName.trim(),
      }),
    ])
    .with('many', () => [
      m.data_model_relation_sentence_many({
        from: here.one,
        to: there.many,
        back: here.many,
      }),
      draft.hasReverse ? m.data_model_relation_sentence_reverse_list({
        from: there.one,
        to: here.many,
        field: draft.reverseName.trim(),
      }) : null,
    ])
    .exhaustive();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();

        if (isValid) {
          create.mutate(dataModelRelationBody({
            table,
            tables,
            draft: { ...draft, name: draft.name.trim(), reverseName: draft.reverseName.trim() },
          }));
        }
      }}
    >
      <DataModelFieldKind kind={kind} onChange={onBack} />
      {schema.isPending ? <Skeleton className="h-40 w-full" /> : null}
      {schema.isError ? (
        <DataProblem
          error={schema.error}
          failed={m.data_model_tables_load_failed()}
          onRetry={() => void schema.refetch()}
        />
      ) : null}
      {schema.isSuccess ? (
        <fieldset className="flex flex-col gap-4" disabled={create.isPending}>
          <div className="flex flex-col gap-1.5">
            <Label>{m.data_model_relation_target()}</Label>
            <Select
              items={choices.map((item) => ({ value: item.table, label: dataModelTableName({ table: item, isPlural: true }) }))}
              value={target?.table ?? null}
              onValueChange={(next) => change({ target: next })}
            >
              <SelectTrigger aria-label={m.data_model_relation_target()}><SelectValue /></SelectTrigger>
              <SelectContent>
                {choices.map((item) => <SelectItem key={item.table} value={item.table}>{dataModelTableName({ table: item, isPlural: true })}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-name`}>{m.data_model_relation_name({ table: here.many })}</Label>
            <Input
              required
              autoComplete="off"
              id={`${id}-name`}
              maxLength={DATA_MODEL.nameMax}
              value={draft.name}
              onChange={(event) => change({ name: event.target.value })}
            />
          </div>
          {kind !== 'list' && !isDeclared ? (
            <DataModelFieldToggle
              hint={m.data_model_relation_reverse_hint({ from: there.one, to: here.many })}
              isChecked={draft.hasReverse}
              label={m.data_model_relation_reverse({ table: there.many })}
              onChange={(hasReverse) => change({ hasReverse })}
            />
          ) : null}
          {isDeclared ? <p className="text-xs text-muted-foreground">{m.data_model_relation_users_hint()}</p> : null}
          {draft.hasReverse ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-reverse`}>{m.data_model_relation_name({ table: there.many })}</Label>
              <Input
                required
                autoComplete="off"
                id={`${id}-reverse`}
                maxLength={DATA_MODEL.nameMax}
                value={draft.reverseName}
                onChange={(event) => change({ reverseName: event.target.value })}
              />
              {kind === 'list' ? <LabelDescription>{m.data_model_relation_list_back_hint({ from: there.one, to: here.one })}</LabelDescription> : null}
            </div>
          ) : null}
          {kind === 'link' ? (
            <DataModelFieldToggle
              hint={m.data_model_relation_required_hint({ from: here.one, to: there.one })}
              isChecked={draft.isRequired}
              label={m.data_model_field_required()}
              onChange={(isRequired) => change({ isRequired })}
            />
          ) : null}
          <div aria-live="polite" className="flex flex-col gap-0.5 rounded-md border px-3 py-2 text-xs/relaxed text-foreground">
            {summary.map((line) => (line ? <p key={line}>{line}</p> : null))}
          </div>
        </fieldset>
      ) : null}
      {create.isError ? (
        <DataProblem
          error={create.error}
          failed={m.data_model_field_create_failed()}
          variant="inline"
        />
      ) : null}
      <DialogFooter>
        <Button
          disabled={create.isPending}
          variant="outline"
          onClick={onClose}
        >{m.ui_cancel()}</Button>
        <ButtonLoading
          disabled={!isValid}
          loading={create.isPending}
          type="submit"
        >{m.data_model_field_create()}</ButtonLoading>
      </DialogFooter>
    </form>
  );
}
