import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { ButtonLoading } from '@repo/ui/button-loading';
import { DialogFooter } from '@repo/ui/dialog';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/select';
import { Skeleton } from '@repo/ui/skeleton';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { dataModelSchemaQuery } from '@/services/data-model/data-model.client';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelBatchWrite, dataModelRelationOperations } from '@/services/data-model/data-model.utils';
import { DataModelFieldKind } from './data-model-field-kind';
import { DataModelFieldToggle } from './data-model-field-toggle';
import { DataModelProblem } from './data-model-problem';
import type { DataModelBatchParams, DataModelFrozen, DataModelRelationDraft } from '@/types/data-model.types';
import type { DataTableDetail } from '@repo/contracts/universal';

interface DataModelFieldRelationProps {
  table: DataTableDetail
  onBack: () => void
  onClose: () => void
}

export function DataModelFieldRelation({ table, onBack, onClose }: DataModelFieldRelationProps) {
  const id = useId();
  const [typed, setTyped] = useState<Partial<DataModelRelationDraft>>({});
  const frozen = useRef<DataModelFrozen<DataModelBatchParams> | null>(null);
  const schema = useQuery(dataModelSchemaQuery());
  const tables = schema.data ?? [];
  const target = tables.find((item) => item.table_key === typed.targetKey) ?? tables.find((item) => item.table_key !== table.table_key) ?? table;
  const isMany = typed.many === true;
  const isReverseMany = typed.reverseMany !== false;
  const label = typed.label ?? (isMany ? target.plural_label : target.label);
  const reverseLabel = typed.reverseLabel ?? (isReverseMany ? table.plural_label : table.label);
  const change = (next: Partial<DataModelRelationDraft>) => setTyped((current) => ({ ...current, ...next }));

  const create = useMutation({
    mutationFn: dataModelBatchWrite,
    meta: { invalidates: [[...DATA_MODEL.queryKey]] },
    onSuccess: onClose,
  });

  const amounts = [
    { value: 'one', label: m.data_model_relation_one() },
    { value: 'several', label: m.data_model_relation_several() },
  ];

  const questions = [
    {
      key: 'many',
      label: m.data_model_relation_amount({ from: table.label, to: target.plural_label }),
      value: isMany,
      onChange: (isSeveral: boolean) => change({ many: isSeveral }),
    },
    {
      key: 'reverse',
      label: m.data_model_relation_amount({ from: target.label, to: table.plural_label }),
      value: isReverseMany,
      onChange: (isSeveral: boolean) => change({ reverseMany: isSeveral }),
    },
  ];

  const names = [
    {
      key: 'label',
      label: m.data_model_relation_name({ table: table.plural_label }),
      value: label,
      onChange: (name: string) => change({ label: name }),
    },
    {
      key: 'reverse',
      label: m.data_model_relation_name({ table: target.plural_label }),
      value: reverseLabel,
      onChange: (name: string) => change({ reverseLabel: name }),
    },
  ];

  const isValid = schema.isSuccess && label.trim() !== '' && reverseLabel.trim() !== '';

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();

        if (!isValid) {
          return;
        }

        const draft = {
          targetKey: target.table_key,
          many: isMany,
          reverseMany: isReverseMany,
          label: label.trim(),
          reverseLabel: reverseLabel.trim(),
          required: typed.required === true,
        };

        const signature = JSON.stringify([table.table_key, draft]);

        const variables = frozen.current?.signature === signature ? frozen.current.variables : {
          idempotencyKey: crypto.randomUUID(),
          operations: dataModelRelationOperations({
            ...draft,
            table,
            target,
            tables,
          }),
        };

        frozen.current = { signature, variables };
        create.mutate(variables);
      }}
    >
      <DataModelFieldKind kind="relation" onChange={onBack} />
      {schema.isPending ? <Skeleton className="h-40 w-full" /> : null}
      {schema.isError ? (
        <DataModelProblem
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
              items={tables.map((item) => ({ value: item.table_key, label: item.plural_label }))}
              value={target.table_key}
              onValueChange={(targetKey) => change({ targetKey })}
            >
              <SelectTrigger aria-label={m.data_model_relation_target()}><SelectValue /></SelectTrigger>
              <SelectContent>
                {tables.map((item) => <SelectItem key={item.table_key} value={item.table_key}>{item.plural_label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {questions.map((question) => (
              <div className="flex flex-col gap-1.5" key={question.key}>
                <Label>{question.label}</Label>
                <Select
                  items={amounts}
                  value={question.value ? 'several' : 'one'}
                  onValueChange={(amount) => question.onChange(amount === 'several')}
                >
                  <SelectTrigger aria-label={question.label}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {amounts.map((amount) => <SelectItem key={amount.value} value={amount.value}>{amount.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ))}
            {names.map((name) => (
              <div className="flex flex-col gap-1.5" key={name.key}>
                <Label htmlFor={`${id}-${name.key}`}>{name.label}</Label>
                <Input
                  required
                  autoComplete="off"
                  id={`${id}-${name.key}`}
                  maxLength={DATA_MODEL.nameMax}
                  value={name.value}
                  onChange={(event) => name.onChange(event.target.value)}
                />
              </div>
            ))}
          </div>
          <div aria-live="polite" className="flex flex-col gap-0.5 rounded-md border px-3 py-2 text-xs/relaxed text-foreground">
            <p>
              {isMany
                ? m.data_model_relation_sentence_several({ from: table.label, to: target.plural_label })
                : m.data_model_relation_sentence_one({ from: table.label, to: target.label })}
            </p>
            <p>
              {isReverseMany
                ? m.data_model_relation_sentence_several({ from: target.label, to: table.plural_label })
                : m.data_model_relation_sentence_one({ from: target.label, to: table.label })}
            </p>
            <p className="text-muted-foreground">{m.data_model_relation_sentence_both({ field: label.trim(), reverse: reverseLabel.trim() })}</p>
          </div>
          <DataModelFieldToggle
            hint={m.data_model_field_required_hint()}
            isChecked={typed.required === true}
            label={m.data_model_field_required()}
            onChange={(isRequired) => change({ required: isRequired })}
          />
        </fieldset>
      ) : null}
      {create.isError ? (
        <DataModelProblem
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
