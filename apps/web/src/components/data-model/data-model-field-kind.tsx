import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { dataModelLabelKind } from '@/services/data-model/data-model.utils';
import { DataModelIconKind } from './data-model-icon';
import type { DataModelKind } from '@/types/data-model.types';

interface DataModelFieldKindProps {
  kind: DataModelKind
  onChange?: () => void
}

export function DataModelFieldKind({ kind, onChange }: DataModelFieldKindProps) {
  return (
    <div className="flex items-center gap-2">
      <DataModelIconKind className="size-4 text-muted-foreground" kind={kind} />
      <span className="text-sm font-medium text-foreground">{dataModelLabelKind(kind)}</span>
      {onChange ? (
        <Button
          size="xs"
          variant="outline"
          onClick={onChange}
        >{m.data_model_field_kind_change()}</Button>
      ) : null}
      <span className="ml-auto text-xs text-muted-foreground">{m.data_model_field_kind_fixed()}</span>
    </div>
  );
}
