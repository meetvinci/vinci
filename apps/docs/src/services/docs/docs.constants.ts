export const DOCS = {
  name: 'Vinci',
  defaultLanguage: 'en',
  languages: ['en', 'pt-PT', 'de', 'es', 'fr'],
  languageNames: {
    en: 'English',
    'pt-PT': 'Português',
    de: 'Deutsch',
    es: 'Español',
    fr: 'Français',
  },
  homeSlug: 'install',
  changelogSlug: 'changelog',
  repositoryUrl: 'https://github.com/meetvinci/vinci/blob/main',
} as const;

export const DOCS_ALERT = {
  attribute: 'data-alert',
  calloutTypes: ['info', 'idea', 'warn', 'error'],
  markers: [
    { marker: '[!NOTE]', type: 'info' },
    { marker: '[!TIP]', type: 'idea' },
    { marker: '[!IMPORTANT]', type: 'info' },
    { marker: '[!WARNING]', type: 'warn' },
    { marker: '[!CAUTION]', type: 'error' },
  ],
} as const;

export const DOCS_BEHAVIORS = {
  heading: 'new behaviors',
  listAttribute: 'data-behaviors',
  itemAttribute: 'data-behavior',
  nestedAttribute: 'data-behavior-nested',
  storagePrefix: 'vinci-docs.new-behaviors:',
  changeEvent: 'vinci-docs-new-behaviors',
} as const;
