import { getRouteApi } from '@tanstack/react-router';
import { buttonVariants } from 'fumadocs-ui/components/ui/button';
import { Children, isValidElement, useId, useRef, useState, useSyncExternalStore } from 'react';
import { docsBehaviorsParse, docsBehaviorsSave, docsBehaviorsStored, docsBehaviorsSubscribe } from '@/services/docs/docs-behaviors.utils';
import { docsTranslations } from '@/services/docs/docs.utils';
import type { DocsBehaviorsItemProps } from '@/types/docs.types';
import type { ComponentProps, ReactNode } from 'react';

const route = getRouteApi('/$lang/$');

const ghost = buttonVariants({
  variant: 'ghost',
  size: 'sm',
  className: 'font-normal text-fd-muted-foreground',
});

export function DocsBehaviors({ children, ...props }: ComponentProps<'ul'>) {
  const { lang, _splat = '' } = route.useParams();
  const text = docsTranslations.get(lang) ?? {};
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState(false);

  const stored = useSyncExternalStore(
    docsBehaviorsSubscribe,
    () => docsBehaviorsStored(_splat),
    () => null,
  );

  const state = docsBehaviorsParse(stored);

  const items = Children.toArray(children).flatMap((child) => {
    if (!isValidElement<DocsBehaviorsItemProps>(child) || child.props['data-behavior'] === undefined) {
      return [];
    }

    const content = Children.toArray(child.props.children);
    const nested = (node: ReactNode) => isValidElement<DocsBehaviorsItemProps>(node) && node.props['data-behavior-nested'] !== undefined;

    return [{ key: child.props['data-behavior'], label: content.filter((node) => !nested(node)), details: content.filter((node) => nested(node)) }];
  });

  const done = items.filter((item) => state.ticked.includes(item.key)).length;

  function tick(key: string, checked: boolean) {
    docsBehaviorsSave(_splat, { ...state, ticked: checked ? [...state.ticked, key] : state.ticked.filter((ticked) => ticked !== key) });
  }

  function clear(confirmed: boolean) {
    if (confirmed) {
      docsBehaviorsSave(_splat, { ...state, ticked: [] });
    }

    setAsking(false);
    toggle.current?.focus();
  }

  return (
    <div className="my-5">
      <div className="-mx-2 flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1">
        <button
          className={ghost}
          ref={toggle}
          type="button"
          onClick={() => docsBehaviorsSave(_splat, { ...state, checklist: !state.checklist })}
        >
          {state.checklist ? text.behaviorsList : text.behaviorsChecklist}
        </button>
        {state.checklist ? (
          <span className="text-xs text-fd-muted-foreground tabular-nums">
            {text.behaviorsCount?.replace('{done}', String(done)).replace('{total}', String(items.length))}
          </span>
        ) : null}
        {state.checklist && done > 0 && !asking ? (
          <span className="ms-auto">
            <button
              className={ghost}
              type="button"
              onClick={() => setAsking(true)}
            >
              {text.behaviorsClear}
            </button>
          </span>
        ) : null}
        {state.checklist && asking ? (
          <span className="ms-auto flex flex-wrap items-center gap-1 text-xs text-fd-muted-foreground">
            <span className="px-1">{text.behaviorsClearAsk}</span>
            <button
              className={ghost}
              type="button"
              onClick={() => clear(true)}
            >
              {text.behaviorsClearYes}
            </button>
            <button
              className={ghost}
              ref={(node) => node?.focus()}
              type="button"
              onClick={() => clear(false)}
            >
              {text.behaviorsClearNo}
            </button>
          </span>
        ) : null}
      </div>
      {state.checklist ? (
        <ul
          {...props}
          className="mt-2 list-none ps-0"
        >
          {items.map((item, index) => (
            <li
              className="ps-0"
              key={`${index}-${item.key}`}
            >
              <div className="flex items-start gap-2.5">
                <input
                  checked={state.ticked.includes(item.key)}
                  className="mt-[0.4em] size-4 shrink-0 cursor-pointer accent-fd-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-ring"
                  id={`${id}-${index}`}
                  type="checkbox"
                  onChange={(event) => tick(item.key, event.target.checked)}
                />
                <label
                  className="cursor-pointer"
                  htmlFor={`${id}-${index}`}
                >
                  {item.label}
                </label>
              </div>
              {item.details.length > 0 ? <div className="ms-6.5">{item.details}</div> : null}
            </li>
          ))}
        </ul>
      ) : (
        <ul
          {...props}
          className="mt-2"
        >
          {children}
        </ul>
      )}
    </div>
  );
}
