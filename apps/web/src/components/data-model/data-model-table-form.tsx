import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { ButtonLoading } from '@repo/ui/button-loading';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Textarea } from '@repo/ui/textarea';
import { useId, useState } from 'react';
import { match } from 'ts-pattern';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelTableName, dataModelTranslation } from '@/services/data-model/data-model.utils';
import { DataModelIconTable } from './data-model-icon';
import type { DataModelTableFormInput } from '@/types/data-model.types';
import type { DataTable } from '@repo/contracts/universal';
import type { ReactNode } from 'react';

interface DataModelTableFormProps {
  table?: DataTable
  submitLabel: string
  isPending: boolean
  problem: ReactNode
  children?: ReactNode
  onSubmit: (input: DataModelTableFormInput) => void
  onCancel?: () => void
}

export function DataModelTableForm({ table, submitLabel, isPending, problem, children, onSubmit, onCancel }: DataModelTableFormProps) {
  const id = useId();
  const names = dataModelTranslation(table?.meta?.translations);
  const [singular, setSingular] = useState(names?.singular ?? (table ? dataModelTableName({ table, isPlural: false }) : ''));
  const [plural, setPlural] = useState(names?.plural ?? (table ? dataModelTableName({ table, isPlural: true }) : ''));
  const [icon, setIcon] = useState(table?.meta?.icon ?? 'folder');
  const [note, setNote] = useState(table?.meta?.note ?? '');
  const isValid = singular.trim() !== '' && plural.trim() !== '';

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
            singular: singular.trim(),
            plural: plural.trim(),
            icon,
            note: note.trim(),
          });
        }
      }}
    >
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={isPending}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-singular`}>{m.data_model_table_label()}</Label>
          <Input
            required
            autoComplete="off"
            id={`${id}-singular`}
            maxLength={DATA_MODEL.nameMax}
            placeholder={m.data_model_table_label_placeholder()}
            value={singular}
            onChange={(event) => setSingular(event.target.value)}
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
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`${id}-note`}>{m.data_model_note()}</Label>
          <Textarea
            id={`${id}-note`}
            placeholder={m.data_model_table_note_placeholder()}
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      </fieldset>
      {children}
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
