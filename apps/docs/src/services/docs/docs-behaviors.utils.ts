import { DOCS_BEHAVIORS } from './docs.constants';
import type { DocsBehaviorsState, DocsHastData } from '@/types/docs.types';
import type * as MdastTypes from 'mdast';

const docsBehaviorsVisit = new Map<string, string>();

function docsBehaviorsText(node: MdastTypes.Nodes): string {
  if (node.type === 'text' || node.type === 'inlineCode') {
    return node.value;
  }

  if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'emphasis' || node.type === 'strong' || node.type === 'delete' || node.type === 'link' || node.type === 'linkReference') {
    return node.children.map((child) => docsBehaviorsText(child)).join('');
  }

  return '';
}

function docsBehaviorsMark(node: MdastTypes.List | MdastTypes.ListItem, attribute: string, value: string) {
  const data: DocsHastData = { ...node.data, hProperties: { [attribute]: value } };
  node.data = data;
}

export function docsBehaviorsRemark() {
  return (tree: MdastTypes.Root) => {
    const index = tree.children.findIndex(
      (node) => node.type === 'heading' && node.depth === 2 && docsBehaviorsText(node).trim().toLowerCase() === DOCS_BEHAVIORS.heading,
    );

    const list = index === -1 ? undefined : tree.children[index + 1];

    if (list?.type !== 'list' || list.ordered) {
      return;
    }

    docsBehaviorsMark(list, DOCS_BEHAVIORS.listAttribute, '');

    for (const item of list.children) {
      const own = item.children.filter((child) => child.type !== 'list');
      docsBehaviorsMark(item, DOCS_BEHAVIORS.itemAttribute, own.map((child) => docsBehaviorsText(child)).join(' ').replace(/\s+/g, ' ').trim());

      for (const child of item.children) {
        if (child.type === 'list') {
          docsBehaviorsMark(child, DOCS_BEHAVIORS.nestedAttribute, '');
        }
      }
    }
  };
}

export function docsBehaviorsSubscribe(onChange: () => void) {
  window.addEventListener(DOCS_BEHAVIORS.changeEvent, onChange);
  window.addEventListener('storage', onChange);

  return () => {
    window.removeEventListener(DOCS_BEHAVIORS.changeEvent, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function docsBehaviorsStored(page: string) {
  const visit = docsBehaviorsVisit.get(page);

  if (visit !== undefined) {
    return visit;
  }

  try {
    return localStorage.getItem(DOCS_BEHAVIORS.storagePrefix + page);
  } catch {
    return null;
  }
}

export function docsBehaviorsParse(stored: string | null): DocsBehaviorsState {
  try {
    const state: Partial<DocsBehaviorsState> | null = JSON.parse(stored ?? 'null');

    return { checklist: state?.checklist === true, ticked: Array.isArray(state?.ticked) ? state.ticked : [] };
  } catch {
    return { checklist: false, ticked: [] };
  }
}

export function docsBehaviorsSave(page: string, state: DocsBehaviorsState) {
  const stored = JSON.stringify(state);

  try {
    localStorage.setItem(DOCS_BEHAVIORS.storagePrefix + page, stored);
    docsBehaviorsVisit.delete(page);
  } catch {
    docsBehaviorsVisit.set(page, stored);
  }

  window.dispatchEvent(new Event(DOCS_BEHAVIORS.changeEvent));
}
