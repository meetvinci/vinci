import type { StoreGlobal, StoreGlobalRows } from '../../types/store.types';

export function storeGlobalRows({ sections, settings, credentials }: StoreGlobal, previous?: StoreGlobalRows): StoreGlobalRows {
  const rows = new Map(credentials.map(({ key, createdAt, updatedAt }) => [
    key,
    createdAt === null || updatedAt === null ? null : { key, createdAt, updatedAt },
  ]));

  return {
    modes: JSON.stringify(sections.map(({ section, mode }) => `${section}:${mode}`).sort()),
    settings: new Map(settings.map(({ key, value }) => [key, value])),
    credentials: rows,
    values: new Map([...previous?.values ?? []].filter(([key]) => {
      const kept = previous?.credentials.get(key);
      const row = rows.get(key);

      return kept && row && kept.updatedAt === row.updatedAt;
    })),
  };
}
