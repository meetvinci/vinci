import { fileRecentsStored } from '@repo/contracts/universal';
import { useNavigate } from '@tanstack/react-router';
import { useFilesStored } from '@/hooks/use-files-stored';
import { filesSearchParse } from '@/services/files-search/files-search.utils';
import { FILES } from '@/services/files/files.constants';

export function useFilesSearch() {
  const navigate = useNavigate();
  const { stored, save } = useFilesStored(FILES.recentsKey);
  const recents = fileRecentsStored.safeParse(stored).data ?? [];

  const remember = (text: string) => {
    const recent = text.trim();

    if (recent !== '') {
      save(JSON.stringify([recent, ...recents.filter((candidate) => candidate !== recent)].slice(0, FILES.recentsMax)));
    }
  };

  const search = (text: string) => {
    const query = filesSearchParse({ text, isTyping: false });

    if (query.q === undefined && query.tag === undefined) {
      return;
    }

    remember(text);
    void navigate({ to: '/library/search', search: query });
  };

  return {
    recents,
    remember,
    search,
    forget: () => save('[]'),
  };
}
