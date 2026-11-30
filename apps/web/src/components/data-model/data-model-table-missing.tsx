import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { Link } from '@tanstack/react-router';

export function DataModelTableMissing() {
  return (
    <div className="flex max-w-xl flex-col items-start gap-2 p-4">
      <p className="text-sm text-foreground">{m.data_model_table_missing()}</p>
      <Button
        render={<Link to="/data-model" />}
        size="sm"
        variant="outline"
      >{m.data_model_table_missing_back()}</Button>
    </div>
  );
}
