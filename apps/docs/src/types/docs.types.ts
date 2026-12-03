import type { Data } from 'mdast';
import type { ReactNode } from 'react';

export interface DocsHastData extends Data {
  hProperties?: Record<string, string>;
}

export interface DocsBehaviorsState {
  checklist: boolean;
  ticked: string[];
}

export interface DocsBehaviorsItemProps {
  'data-behavior'?: string;
  'data-behavior-nested'?: string;
  children?: ReactNode;
}
