import { Label, LabelDescription } from '@repo/ui/label';
import { Switch } from '@repo/ui/switch';
import { useId } from 'react';

interface DataModelFieldToggleProps {
  label: string
  hint: string
  isChecked: boolean
  onChange: (isChecked: boolean) => void
}

export function DataModelFieldToggle({ label, hint, isChecked, onChange }: DataModelFieldToggleProps) {
  const id = useId();

  return (
    <div className="flex items-start gap-2.5">
      <Switch
        checked={isChecked}
        id={id}
        onCheckedChange={onChange}
      />
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>{label}</Label>
        <LabelDescription>{hint}</LabelDescription>
      </div>
    </div>
  );
}
