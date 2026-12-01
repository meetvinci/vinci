import { m } from '@repo/i18n/client';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@repo/ui/input-group';
import { Kbd } from '@repo/ui/kbd';
import { useEffect, useRef, useState } from 'react';
import { filesSearchParse } from '@/services/files-search/files-search.utils';
import { FILES } from '@/services/files/files.constants';
import IconSearch from '~icons/lucide/search';
import IconX from '~icons/lucide/x';
import type * as FilesTypes from '@/types/files.types';

interface FilesSearchFieldProps {
  query?: string
  onSearch: (text: string, query: Partial<FilesTypes.FilesQuery>) => void
  onType?: (query: Partial<FilesTypes.FilesQuery>) => void
  onClear?: () => void
}

export function FilesSearchField({ query = '', onSearch, onType, onClear }: FilesSearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [text, setText] = useState(query);
  const [seen, setSeen] = useState(query);

  if (seen !== query) {
    setSeen(query);
    setText((filesSearchParse({ text, isTyping: true }).q ?? '') === query ? text : query);
  }

  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      const isTyping = event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="alertdialog"]') !== null;

      if (event.key === '/' && !isTyping && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };

    window.addEventListener('keydown', focus);

    return () => window.removeEventListener('keydown', focus);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const read = (value: string, isTyping: boolean) => {
    const { q, tag } = filesSearchParse({ text: value, isTyping });

    return tag === undefined ? { q } : { q, tag };
  };

  const type = (value: string) => {
    clearTimeout(timer.current);

    if (!onType) {
      setText(value);
      return;
    }

    const next = read(value, true);
    setText(next.tag === undefined ? value : `${next.q ?? ''} `.trimStart());
    timer.current = setTimeout(() => onType(next), next.tag === undefined ? FILES.typingMs : 0);
  };

  const clear = () => {
    clearTimeout(timer.current);
    setText('');
    onClear?.();
  };

  return (
    <search className="min-w-0 flex-1">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          clearTimeout(timer.current);
          const next = read(text, false);

          if (onType) {
            setText(next.q ?? '');
          }

          onSearch(text, next);
        }}
      >
        <InputGroup variant="search">
          <InputGroupAddon><IconSearch aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput
            aria-label={m.files_search()}
            autoComplete="off"
            enterKeyHint="search"
            maxLength={1000}
            placeholder={m.files_search_placeholder()}
            ref={input}
            value={text}
            onChange={(event) => type(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') {
                return;
              }

              event.stopPropagation();
              event.currentTarget.blur();

              if (!onType) {
                clear();
              }
            }}
          />
          <InputGroupAddon align="inline-end">
            {text ? (
              <InputGroupButton
                aria-label={m.files_search_clear()}
                size="icon-xs"
                onClick={() => {
                  clear();
                  input.current?.focus();
                }}
              ><IconX /></InputGroupButton>
            ) : <Kbd aria-hidden="true" className="max-sm:hidden">/</Kbd>}
          </InputGroupAddon>
        </InputGroup>
      </form>
    </search>
  );
}
