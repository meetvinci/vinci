import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { DataModelProblem } from './data-model-problem';
import type * as DataModelTypes from '@/types/data-model.types';

interface DataModelRecordFailureProps {
  failure: DataModelTypes.DataModelEntryFailure
  label: string
  onRetry: () => void
  onDismiss: () => void
}

export function DataModelRecordFailure({ failure, label, onRetry, onDismiss }: DataModelRecordFailureProps) {
  return (
    <div className="px-2 pb-1.5">
      <DataModelProblem
        error={failure.error}
        failed={m.data_model_record_field_failed({ field: label })}
        variant="inline"
      >
        <Button
          size="xs"
          variant="outline"
          onClick={onRetry}
        >{m.data_model_retry()}</Button>
        <Button
          size="xs"
          variant="quiet"
          onClick={onDismiss}
        >{m.data_model_record_dismiss()}</Button>
      </DataModelProblem>
    </div>
  );
}
