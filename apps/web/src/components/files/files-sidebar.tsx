import { m } from '@repo/i18n/client';
import * as Sidebar from '@repo/ui/sidebar';
import { Link, useMatch } from '@tanstack/react-router';
import IconFiles from '~icons/lucide/files';

export function FilesSidebar() {
  const { setOpenMobile } = Sidebar.useSidebar();
  const isOpen = useMatch({ from: '/_chat/library', shouldThrow: false }) !== undefined;

  return (
    <Sidebar.SidebarGroup className="-mt-2">
      <Sidebar.SidebarMenu>
        <Sidebar.SidebarMenuItem>
          <Sidebar.SidebarMenuButton
            className="group-data-[collapsible=icon]:mx-auto"
            isActive={isOpen}
            render={(
              <Link
                search={{}}
                to="/library"
                onClick={() => setOpenMobile(false)}
              />
            )}
            tooltip={m.files_title()}
          >
            <IconFiles aria-hidden="true" />
            <span>{m.files_title()}</span>
          </Sidebar.SidebarMenuButton>
        </Sidebar.SidebarMenuItem>
      </Sidebar.SidebarMenu>
    </Sidebar.SidebarGroup>
  );
}
