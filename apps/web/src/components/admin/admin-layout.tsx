import { ORPCError } from '@orpc/client';
import { env } from '@repo/env/client';
import { m } from '@repo/i18n/client';
import { Alert, AlertDescription, AlertTitle } from '@repo/ui/alert';
import { Button } from '@repo/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@repo/ui/empty';
import { LayoutError } from '@repo/ui/layout/layout-error';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { SettingsPasswordDialog } from '@/components/settings/settings-password';
import { adminMeQuery, adminUsersQuery } from '@/services/admin/admin.client';
import { ADMIN } from '@/services/admin/admin.constants';
import IconArrowLeft from '~icons/lucide/arrow-left';
import IconInfo from '~icons/lucide/info';
import IconUserPlus from '~icons/lucide/user-plus';
import type { ErrorComponentProps } from '@tanstack/react-router';
import type { ReactNode } from 'react';

interface AdminLayoutProps {
  children: ReactNode
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const { data: { email, version, hasWorkspace } } = useSuspenseQuery(adminMeQuery());
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const pathname = useLocation({ select: (location) => location.pathname });
  const { userId } = useParams({ strict: false });
  const isGlobal = userId === ADMIN.templateId;

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-4 py-3 md:px-6">
        {hasWorkspace ? (
          <Button
            render={(
              <a href="/rooms">
                <IconArrowLeft />
                {m.admin_back_to_app()}
              </a>
            )}
            size="sm"
            variant="ghost"
          />
        ) : null}
        <p className="text-base font-semibold tracking-tight">{m.admin_title({ name: env.VITE_APP_NAME })}</p>
        <nav aria-label={m.admin_nav()} className="flex items-center gap-1">
          <AdminLayoutNavLink isCurrent={!isGlobal && pathname.startsWith('/admin/users')} to="/admin/users">{m.admin_users_title()}</AdminLayoutNavLink>
          <AdminLayoutNavLink
            isCurrent={isGlobal}
            params={{ userId: ADMIN.templateId }}
            to="/admin/users/$userId/settings"
          >
            {m.admin_global_title()}
          </AdminLayoutNavLink>
          <AdminLayoutNavLink isCurrent={pathname.startsWith('/admin/admins')} to="/admin/admins">{m.admin_admins_title()}</AdminLayoutNavLink>
          <AdminLayoutNavLink isCurrent={pathname.startsWith('/admin/activity')} to="/admin/activity">{m.admin_activity_title()}</AdminLayoutNavLink>
        </nav>
        <p className="ml-auto truncate text-sm text-muted-foreground">{m.admin_signed_in_as({ email })}</p>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setIsChangingPassword(true)}
        >
          {m.settings_password_change()}
        </Button>
        {isChangingPassword ? <SettingsPasswordDialog onOpenChange={setIsChangingPassword} /> : null}
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 md:px-6">
        {hasWorkspace ? null : <AdminLayoutNoWorkspace email={email} />}
        {children}
      </main>
      <footer className="mx-auto w-full max-w-6xl px-4 pb-4 md:px-6">
        <p className="text-xs text-muted-foreground select-text">{m.admin_version({ name: env.VITE_APP_NAME, version })}</p>
      </footer>
    </div>
  );
}

interface AdminLayoutNoWorkspaceProps {
  email: string
}

function AdminLayoutNoWorkspace({ email }: AdminLayoutNoWorkspaceProps) {
  const { data: users } = useQuery(adminUsersQuery());
  const own = users?.find((user) => user.email.toLowerCase() === email.toLowerCase());
  const isStarting = own?.enabled === true;

  useQuery({ ...adminMeQuery(), refetchInterval: isStarting ? ADMIN.usersRefreshMs : false });

  if (isStarting) {
    return (
      <Alert>
        <IconInfo />
        <AlertTitle>{m.admin_no_workspace_starting()}</AlertTitle>
        <AlertDescription>{m.admin_no_workspace_starting_hint()}</AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert>
      <IconInfo />
      <AlertTitle>{m.admin_no_workspace()}</AlertTitle>
      <AlertDescription>
        <p>{own ? m.admin_no_workspace_login_off_hint({ email }) : m.admin_no_workspace_hint({ email })}</p>
        <Button
          className="mt-2"
          render={own ? (
            <Link params={{ userId: own.id }} to="/admin/users/$userId">{m.admin_no_workspace_open()}</Link>
          ) : (
            <Link search={{ email }} to="/admin/users/create">
              <IconUserPlus />
              {m.admin_no_workspace_add()}
            </Link>
          )}
          size="sm"
          variant="outline"
        />
      </AlertDescription>
    </Alert>
  );
}

interface AdminLayoutNavLinkProps {
  to: '/admin/users' | '/admin/admins' | '/admin/activity' | '/admin/users/$userId/settings'
  params?: { userId: string }
  isCurrent: boolean
  children: ReactNode
}

function AdminLayoutNavLink({ to, params, isCurrent, children }: AdminLayoutNavLinkProps) {
  return (
    <Link
      activeOptions={{ exact: true }}
      className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground data-current:bg-muted data-current:text-foreground"
      data-current={isCurrent || undefined}
      params={params}
      to={to}
    >
      {children}
    </Link>
  );
}

interface AdminLayoutErrorProps {
  error: ErrorComponentProps['error']
}

export function AdminLayoutError({ error }: AdminLayoutErrorProps) {
  if (error instanceof ORPCError && (error.code === 'FORBIDDEN' || error.code === 'UNAUTHORIZED')) {
    return (
      <main className="flex h-svh items-center justify-center">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{error.code === 'FORBIDDEN' ? m.admin_forbidden() : m.admin_signed_out()}</EmptyTitle>
            <EmptyDescription>{m.admin_forbidden_hint()}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </main>
    );
  }

  return (
    <main className="flex h-svh">
      <LayoutError error={error} />
    </main>
  );
}
