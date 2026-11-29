import { useRender } from '@base-ui/react/use-render';
import { useState } from 'react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '../dropdown-menu';
import { RoomsActions } from './rooms-actions';
import type { RoomsChat } from '@repo/client/client';
import type { ComponentProps, MouseEvent, ReactElement } from 'react';

interface RoomsSettingsMenuProps {
  chat: RoomsChat
  children: ReactElement
  button?: ReactElement
  align?: ComponentProps<typeof DropdownMenuContent>['align']
}

export function RoomsSettingsMenu({ chat, children, button, align = 'start' }: RoomsSettingsMenuProps) {
  const [open, setOpen] = useState(false);

  const openOnRightClick = (event: MouseEvent) => {
    if (event.target === document.activeElement) {
      return;
    }

    event.preventDefault();
    setOpen(true);
  };

  const row = useRender({ render: children, props: { onContextMenu: openOnRightClick } });

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      {button ? (
        <>
          {row}
          <DropdownMenuTrigger render={button} />
        </>
      ) : (
        <DropdownMenuTrigger
          nativeButton={false}
          render={children}
          onClick={(event) => event.preventBaseUIHandler()}
          onContextMenu={openOnRightClick}
          onMouseDown={(event) => event.preventBaseUIHandler()}
          onPointerDown={(event) => event.preventBaseUIHandler()}
        />
      )}
      <DropdownMenuContent align={align}>
        <RoomsActions chat={chat} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
