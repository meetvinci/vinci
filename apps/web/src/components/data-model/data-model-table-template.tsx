import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from '@repo/ui/dropdown-menu';
import { Input } from '@repo/ui/input';
import { Label, LabelDescription } from '@repo/ui/label';
import { useId, useRef } from 'react';
import { dataModelLinkTable } from '@/services/data-model/data-model-link.utils';
import { DATA_MODEL } from '@/services/data-model/data-model.constants';
import { dataModelFieldName, dataModelFields, dataModelKind } from '@/services/data-model/data-model.utils';
import IconPlus from '~icons/lucide/plus';
import { DataModelIconKind } from './data-model-icon';
import type { DataField, DataTable } from '@repo/contracts/universal';

interface DataModelTableTemplateProps {
  table: DataTable
  tables: DataTable[]
  value: string
  onChange: (value: string) => void
}

export function DataModelTableTemplate({ table, tables, value, onChange }: DataModelTableTemplateProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const shown = (candidates: DataField[]) => candidates.filter((field) => field.meta?.hidden !== true && dataModelKind(field) !== 'other');

  const insert = (path: string) => {
    const at = input.current?.selectionStart ?? value.length;
    const token = `{{${path}}}`;

    onChange(`${value.slice(0, at)}${token}${value.slice(input.current?.selectionEnd ?? at)}`);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(at + token.length, at + token.length);
    });
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-template`}>{m.data_model_template()}</Label>
      <div className="flex items-center gap-2">
        <Input
          autoComplete="off"
          id={`${id}-template`}
          maxLength={DATA_MODEL.nameMax}
          placeholder={m.data_model_template_placeholder({ example: '{{first_name}} {{last_name}}' })}
          ref={input}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button className="shrink-0" variant="outline" />}>
            <IconPlus />
            {m.data_model_template_insert()}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {shown(dataModelFields(table)).map((field) => {
              const target = field.relation?.type === 'm2o' ? dataModelLinkTable(tables, field.relation.table) : undefined;

              const label = (
                <>
                  <DataModelIconKind kind={dataModelKind(field)} />
                  <span className="truncate">{dataModelFieldName(field)}</span>
                </>
              );

              if (!target) {
                return <DropdownMenuItem key={field.field} onClick={() => insert(field.field)}>{label}</DropdownMenuItem>;
              }

              return (
                <DropdownMenuSub key={field.field}>
                  <DropdownMenuSubTrigger>{label}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-56">
                    <DropdownMenuItem onClick={() => insert(field.field)}>{m.data_model_template_title()}</DropdownMenuItem>
                    {shown(dataModelFields(target)).filter((inner) => !inner.relation).map((inner) => (
                      <DropdownMenuItem key={inner.field} onClick={() => insert(`${field.field}.${inner.field}`)}>
                        <DataModelIconKind kind={dataModelKind(inner)} />
                        <span className="truncate">{dataModelFieldName(inner)}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <LabelDescription>{m.data_model_template_hint()}</LabelDescription>
    </div>
  );
}
