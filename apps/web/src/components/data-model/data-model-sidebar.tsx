import { m } from '@repo/i18n/client';
import * as Sidebar from '@repo/ui/sidebar';
import { useQuery } from '@tanstack/react-query';
import { Link, useMatch, useParams } from '@tanstack/react-router';
import { dataModelTablesQuery } from '@/services/data-model/data-model.client';
import IconDatabase from '~icons/lucide/database';
import IconPlus from '~icons/lucide/plus';
import { DataModelIconTable } from './data-model-icon';

export function DataModelSidebar() {
  const { setOpenMobile } = Sidebar.useSidebar();
  const isOpen = useMatch({ from: '/_chat/data-model', shouldThrow: false }) !== undefined;
  const isCreating = useMatch({ from: '/_chat/data-model/create', shouldThrow: false }) !== undefined;
  const { tableKey } = useParams({ strict: false });
  const tables = useQuery({ ...dataModelTablesQuery(), enabled: isOpen });
  const isRoot = isOpen && !isCreating && tableKey === undefined;

  return (
    <Sidebar.SidebarGroup className="-mt-2">
      <Sidebar.SidebarMenu>
        <Sidebar.SidebarMenuItem>
          <Sidebar.SidebarMenuButton
            className="group-data-[collapsible=icon]:mx-auto"
            isActive={isRoot}
            render={<Link to="/data-model" onClick={() => setOpenMobile(false)} />}
            tooltip={m.data_model_title()}
          >
            <IconDatabase aria-hidden="true" />
            <span>{m.data_model_title()}</span>
          </Sidebar.SidebarMenuButton>
          {isOpen ? (
            <Sidebar.SidebarMenuSub>
              {tables.isPending ? <Sidebar.SidebarMenuSubItem><Sidebar.SidebarMenuSkeleton /></Sidebar.SidebarMenuSubItem> : null}
              {tables.data?.map((table) => (
                <Sidebar.SidebarMenuSubItem key={table.table_key}>
                  <Sidebar.SidebarMenuSubButton
                    isActive={tableKey === table.table_key}
                    render={(
                      <Link
                        params={{ tableKey: table.table_key }}
                        to="/data-model/$tableKey"
                        onClick={() => setOpenMobile(false)}
                      />
                    )}
                  >
                    <DataModelIconTable icon={table.icon} />
                    <span>{table.plural_label}</span>
                  </Sidebar.SidebarMenuSubButton>
                </Sidebar.SidebarMenuSubItem>
              ))}
              <Sidebar.SidebarMenuSubItem>
                <Sidebar.SidebarMenuSubButton isActive={isCreating} render={<Link to="/data-model/create" onClick={() => setOpenMobile(false)} />}>
                  <IconPlus aria-hidden="true" />
                  <span>{m.data_model_table_new()}</span>
                </Sidebar.SidebarMenuSubButton>
              </Sidebar.SidebarMenuSubItem>
            </Sidebar.SidebarMenuSub>
          ) : null}
        </Sidebar.SidebarMenuItem>
      </Sidebar.SidebarMenu>
    </Sidebar.SidebarGroup>
  );
}
