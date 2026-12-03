import { Input } from '@repo/ui/input';
import { Textarea } from '@repo/ui/textarea';
import { useEffect, useRef, useState } from 'react';
import { match } from 'ts-pattern';
import type * as DataModelTypes from '@/types/data-model.types';
import type { KeyboardEvent } from 'react';

interface DataModelCellInputProps {
  kind: DataModelTypes.DataModelKind
  label: string
  maxLength?: number
  initial: string
  layout: 'grid' | 'row'
  seed?: string
  onCommit: (text: string) => void
  onDone: (step?: DataModelTypes.DataModelCellStep) => void
}

export function DataModelCellInput({ kind, label, maxLength, initial, layout, seed, onCommit, onDone }: DataModelCellInputProps) {
  const isLong = kind === 'long_text' || (kind === 'text' && initial.includes('\n'));
  const isNumber = kind === 'integer' || kind === 'decimal';

  const typed = match({
    kind,
    seed,
    isLong,
  })
    .with({ kind: 'date' }, { kind: 'datetime' }, { isLong: true }, () => undefined)
    .with({ kind: 'integer' }, () => (/^[\d-]$/u.test(seed ?? '') ? seed : undefined))
    .with({ kind: 'decimal' }, () => (/^[\d.,-]$/u.test(seed ?? '') ? seed : undefined))
    .otherwise(() => seed);

  const [text, setText] = useState(typed ?? initial);
  const isFinished = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => (input.current ?? area.current)?.focus(), []);

  const type = match(kind)
    .with('date', () => 'date')
    .with('datetime', () => 'datetime-local')
    .otherwise(() => 'text');

  const finish = (step?: DataModelTypes.DataModelCellStep) => {
    if (isFinished.current) {
      return;
    }

    isFinished.current = true;

    if (text !== initial && input.current?.validity.badInput !== true) {
      onCommit(text);
    }

    onDone(step);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    match(event.key)
      .when(() => isLong && event.key === 'Enter' && event.shiftKey, () => undefined)
      .with('Enter', () => {
        event.preventDefault();
        finish('down');
      })
      .with('Tab', () => {
        event.preventDefault();
        finish(event.shiftKey ? 'previous' : 'next');
      })
      .with('Escape', () => {
        event.preventDefault();
        isFinished.current = true;
        onDone();
      })
      .otherwise(() => undefined);

    event.stopPropagation();
  };

  if (isLong) {
    return (
      <Textarea
        aria-label={label}
        autoComplete="off"
        maxLength={maxLength}
        ref={area}
        rows={1}
        value={text}
        variant="cell"
        onBlur={() => finish()}
        onChange={(event) => setText(event.target.value)}
        onClick={(event) => event.stopPropagation()}
        onFocus={(event) => event.target.setSelectionRange(text.length, text.length)}
        onKeyDown={onKeyDown}
      />
    );
  }

  return (
    <Input
      aria-label={label}
      autoComplete="off"
      inputMode={match(kind).with('integer', () => 'numeric' as const).with('decimal', () => 'decimal' as const).otherwise(() => undefined)}
      maxLength={maxLength}
      ref={input}
      type={type}
      value={text}
      variant={isNumber && layout === 'grid' ? 'cell-end' : 'cell'}
      onBlur={() => finish()}
      onChange={(event) => setText(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onFocus={(event) => {
        if (type !== 'text') {
          return;
        }

        if (typed === undefined) {
          event.target.select();
          return;
        }

        event.target.setSelectionRange(text.length, text.length);
      }}
      onKeyDown={onKeyDown}
    />
  );
}
