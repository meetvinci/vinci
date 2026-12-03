import { defineI18n } from 'fumadocs-core/i18n';
import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';
import { uiTranslations } from 'fumadocs-ui/i18n';
import { DOCS } from './docs.constants';

const docsI18n = defineI18n({
  defaultLanguage: DOCS.defaultLanguage,
  languages: [...DOCS.languages],
  parser: 'dot',
});

export const docsTranslations = docsI18n
  .translations()
  .extend(uiTranslations())
  .extend({ keys: ['behaviorsChecklist', 'behaviorsList', 'behaviorsCount', 'behaviorsClear', 'behaviorsClearAsk', 'behaviorsClearYes', 'behaviorsClearNo'] })
  .add({
    en: {
      displayName: DOCS.languageNames.en,
      behaviorsChecklist: 'Check off',
      behaviorsList: 'Show as list',
      behaviorsCount: '{done} of {total}',
      behaviorsClear: 'Clear ticks',
      behaviorsClearAsk: 'Clear every tick on this page?',
      behaviorsClearYes: 'Clear',
      behaviorsClearNo: 'Cancel',
    },
    'pt-PT': {
      displayName: DOCS.languageNames['pt-PT'],
      behaviorsChecklist: 'Marcar itens',
      behaviorsList: 'Mostrar como lista',
      behaviorsCount: '{done} de {total}',
      behaviorsClear: 'Limpar marcas',
      behaviorsClearAsk: 'Limpar todas as marcas desta página?',
      behaviorsClearYes: 'Limpar',
      behaviorsClearNo: 'Cancelar',
    },
    de: {
      displayName: DOCS.languageNames.de,
      behaviorsChecklist: 'Abhaken',
      behaviorsList: 'Als Liste zeigen',
      behaviorsCount: '{done} von {total}',
      behaviorsClear: 'Häkchen entfernen',
      behaviorsClearAsk: 'Alle Häkchen auf dieser Seite entfernen?',
      behaviorsClearYes: 'Entfernen',
      behaviorsClearNo: 'Abbrechen',
    },
    es: {
      displayName: DOCS.languageNames.es,
      behaviorsChecklist: 'Marcar',
      behaviorsList: 'Ver como lista',
      behaviorsCount: '{done} de {total}',
      behaviorsClear: 'Quitar marcas',
      behaviorsClearAsk: '¿Quitar todas las marcas de esta página?',
      behaviorsClearYes: 'Quitar',
      behaviorsClearNo: 'Cancelar',
    },
    fr: {
      displayName: DOCS.languageNames.fr,
      behaviorsChecklist: 'Cocher',
      behaviorsList: 'Afficher en liste',
      behaviorsCount: '{done} sur {total}',
      behaviorsClear: 'Effacer les coches',
      behaviorsClearAsk: 'Effacer toutes les coches de cette page ?',
      behaviorsClearYes: 'Effacer',
      behaviorsClearNo: 'Annuler',
    },
  });

export const docsCollection = defineDocs({
  dir: '../../docs',
  docs: {
    async: true,
    files: ['install/**/*.{md,mdx}', 'use/**/*.mdx', 'changelog/**/*.{md,mdx}'],
  },
  meta: {
    files: ['**/meta*.json'],
  },
});

export const docsSource = loader({
  source: docsCollection.toFumadocsSource(),
  baseUrl: '/',
  i18n: docsI18n,
  pageTree: { sort: { options: { numeric: true } } },
});

export function docsPageHref(href: string, slugs: string[], language: string) {
  const page = docsSource.getPage(slugs, language);

  if (!page || /^([a-z]+:|\/|#)/.test(href)) {
    return href;
  }

  const relative = href.startsWith('.') ? href : `./${href}`;
  const resolved = docsSource.resolveHref(relative, page);

  if (resolved !== relative) {
    return resolved;
  }

  const { pathname, hash } = new URL(relative, `file:///docs/${page.path}`);

  return `${DOCS.repositoryUrl}${pathname}${hash}`;
}

export function docsChangelogVersions(language: string) {
  return docsSource
    .getPages(language)
    .filter((page) => page.slugs[0] === DOCS.changelogSlug && page.slugs.length === 2)
    .sort((a, b) => b.path.localeCompare(a.path, undefined, { numeric: true }));
}
