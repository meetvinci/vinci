import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { ButtonLoading } from '@repo/ui/button-loading';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { useId, useState } from 'react';
import { match } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { DataModelIconTable } from './data-model-icon';
import type { DataModelTableInput } from '@/types/data-model.types';
import type { DataTable } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface DataModelTableFormProps {
  table?: DataTable
  submitLabel: string
  isPending: boolean
  problem: ReactNode
  onSubmit: (input: Required<DataModelTableInput>) => void
  onCancel?: () => void
}

export function DataModelTableForm({ table, submitLabel, isPending, problem, onSubmit, onCancel }: DataModelTableFormProps) {
  const id = useId();
  const [label, setLabel] = useState(table?.label ?? '');
  const [plural, setPlural] = useState(table?.plural_label ?? '');
  const [icon, setIcon] = useState(table?.icon ?? 'folder');
  const name = label.trim();
  const pluralName = plural.trim();
  const isValid = name !== '' && pluralName !== '';

  const iconLabel = (item: string) => match(item)
    .with('user', () => m.data_model_icon_user())
    .with('building', () => m.data_model_icon_building())
    .with('briefcase', () => m.data_model_icon_briefcase())
    .with('receipt', () => m.data_model_icon_receipt())
    .with('box', () => m.data_model_icon_box())
    .with('tag', () => m.data_model_icon_tag())
    .with('calendar', () => m.data_model_icon_calendar())
    .with('file', () => m.data_model_icon_file())
    .with('star', () => m.data_model_icon_star())
    .with('heart', () => m.data_model_icon_heart())
    .with('pin', () => m.data_model_icon_pin())
    .with('cart', () => m.data_model_icon_cart())
    .with('phone', () => m.data_model_icon_phone())
    .with('mail', () => m.data_model_icon_mail())
    .with('wrench', () => m.data_model_icon_wrench())
    .otherwise(() => m.data_model_icon_folder());

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();

        if (isValid) {
          onSubmit({
            label: name,
            plural_label: pluralName,
            icon,
          });
        }
      }}
    >
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={isPending}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-label`}>{m.data_model_table_label()}</Label>
          <Input
            required
            autoComplete="off"
            id={`${id}-label`}
            maxLength={DATA_MODEL.nameMax}
            placeholder={m.data_model_table_label_placeholder()}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-plural`}>{m.data_model_table_plural()}</Label>
          <Input
            required
            autoComplete="off"
            id={`${id}-plural`}
            maxLength={DATA_MODEL.nameMax}
            placeholder={m.data_model_table_plural_placeholder()}
            value={plural}
            onChange={(event) => setPlural(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label>{m.data_model_table_icon()}</Label>
          <div className="flex flex-wrap gap-1">
            {DATA_MODEL.icons.map((item) => (
              <Button
                aria-label={iconLabel(item)}
                aria-pressed={icon === item}
                key={item}
                size="icon-sm"
                title={iconLabel(item)}
                variant={icon === item ? 'default' : 'outline'}
                onClick={() => setIcon(item)}
              >
                <DataModelIconTable className="size-4" icon={item} />
              </Button>
            ))}
          </div>
        </div>
      </fieldset>
      {problem}
      <div className="flex items-center justify-end gap-2">
        {onCancel ? (
          <Button
            disabled={isPending}
            variant="outline"
            onClick={onCancel}
          >{m.ui_cancel()}</Button>
        ) : null}
        <ButtonLoading
          disabled={!isValid}
          loading={isPending}
          type="submit"
        >{submitLabel}</ButtonLoading>
      </div>
    </form>
  );
}
