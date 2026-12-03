import { useEffect, useRef, useState } from 'react';
import type * as FilesTypes from '@/types/files.types';

export function useFilesTextDraft({ initial, onCommit }: FilesTypes.FilesTextDraftParams) {
  const [text, setText] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const isCancelled = useRef(false);

  if (seen !== initial) {
    setSeen(initial);
    setText(text === seen ? initial : text);
  }

  const finish = () => {
    if (isCancelled.current) {
      isCancelled.current = false;
      return;
    }

    if (text !== initial && !onCommit(text)) {
      setText(initial);
    }
  };

  const latestFinish = useRef(finish);

  useEffect(() => {
    latestFinish.current = finish;
  });

  useEffect(() => () => latestFinish.current(), []);

  return {
    text,
    change: setText,
    cancel: () => {
      isCancelled.current = true;
      setText(initial);
    },
    finish,
  };
}
