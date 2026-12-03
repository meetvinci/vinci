import { botModelUsage } from '@repo/client/client';
import { useRpc } from '@repo/client/react';
import { providerAuthType } from '@repo/contracts/universal';
import { env } from '@repo/env/client';
import { m } from '@repo/i18n/client';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/cn';
import { SectionDialog, SectionDialogBody, SectionDialogNav, SectionDialogNavItem, SectionDialogNavTitle } from '@repo/ui/section-dialog';
import { SettingsAppearance } from '@repo/ui/settings/settings-appearance';
import { SettingsDevices } from '@repo/ui/settings/settings-devices';
import { SettingsProviders } from '@repo/ui/settings/settings-providers';
import { SettingsSecrets } from '@repo/ui/settings/settings-secrets';
import { SettingsServer } from '@repo/ui/settings/settings-server';
import { SettingsSources } from '@repo/ui/settings/settings-sources';
import { SettingsThemeCreate } from '@repo/ui/settings/settings-theme-create';
import { SettingsToolsPolicy } from '@repo/ui/settings/settings-tools-policy';
import { Skeleton } from '@repo/ui/skeleton';
import { useSuspenseQuery } from '@tanstack/react-query';
import { ClientOnly, Link, Navigate, useHydrated, useNavigate } from '@tanstack/react-router';
import { Suspense, useEffect } from 'react';
import { match } from 'ts-pattern';
import { SettingsCall } from '@/components/settings/settings-call';
import { SettingsChat } from '@/components/settings/settings-chat';
import { SettingsDesktop } from '@/components/settings/settings-desktop';
import { SettingsGeneral } from '@/components/settings/settings-general';
import { SettingsManaged } from '@/components/settings/settings-managed';
import { SettingsModelSwap } from '@/components/settings/settings-model-swap';
import { SettingsModels } from '@/components/settings/settings-models';
import { SettingsModelsDefault } from '@/components/settings/settings-models-default';
import { SettingsSpeech } from '@/components/settings/settings-speech';
import { SettingsTools } from '@/components/settings/settings-tools';
import { SettingsTranscription } from '@/components/settings/settings-transcription';
import { useMutationPending } from '@/hooks/use-mutation-pending';
import { useSectionScope } from '@/hooks/use-section-scope';
import { useTeam } from '@/hooks/use-team';
import { SETTINGS_ADMIN_AUTH_TYPES, SETTINGS_ADMIN_HIDDEN, SETTINGS_NAV, SETTINGS_READ_ONLY_CLASS } from '@/services/settings/settings.constants';
import { settingsIsTeamVisible } from '@/services/settings/settings.utils';
import type { SettingsSectionFrame } from '@/types/settings.types';
import type { ConnectionInfo } from '@repo/client/client';
import type { SettingsSection } from '@repo/contracts/universal';

interface SettingsDialogProps {
  variant?: 'dialog' | 'page'
  connection: ConnectionInfo | null
  section: SettingsSection
  view: 'theme' | 'swap' | undefined
  modelKey: string | undefined
  deviceId: string | undefined
  providerId: string | undefined
  sections?: readonly SettingsSection[]
  frame?: SettingsSectionFrame | null
  onClose: () => void
}

export function SettingsDialog({ variant, connection, section, view, modelKey, deviceId, providerId, sections, frame, onClose }: SettingsDialogProps) {
  const { rpc } = useRpc();
  const navigate = useNavigate();
  const scope = useSectionScope();
  const team = useTeam();

  const current = SETTINGS_NAV.find((item) => item.id === section) ?? SETTINGS_NAV[0];

  const isBusy = useMutationPending([
    rpc.devices.revoke.mutationKey(),
    rpc.providers.logout.mutationKey(),
    rpc.bots.swapModels.mutationKey(),
  ]);

  if (!settingsIsTeamVisible({ ...team, section })) {
    return <Navigate {...scope.settings.section('general')} />;
  }

  const isInert = frame?.isLocked === true && section !== 'secrets';
  const description = current.id === 'chat' && !team.isAdvanced ? m.settings_chat_hint_basic() : current.description();

  return (
    <SectionDialog
      description={m.settings_description({ name: env.VITE_APP_NAME })}
      isBusy={isBusy}
      title={m.settings_title()}
      variant={variant}
      onClose={onClose}
    >
      <SettingsDialogNav section={section} sections={sections} />
      <SectionDialogBody
        actions={view ? undefined : frame?.actions}
        description={view ? undefined : description}
        key={`${section}-${view ?? ''}`}
        title={view ? undefined : current.label()}
      >
        {frame?.notice}
        <div
          className={cn('flex flex-col gap-10', isInert && SETTINGS_READ_ONLY_CLASS)}
          inert={isInert}
          key={frame?.isLocked ? 'locked' : 'open'}
        >
          <Suspense fallback={<Skeleton className="h-48 w-full" />}>
            <SettingsDialogSection
              connection={connection}
              deviceId={deviceId}
              isLocked={frame?.isLocked ?? false}
              modelKey={modelKey}
              providerId={providerId}
              section={section}
              view={view}
              onBack={() => void navigate(scope.settings.section(section))}
            />
          </Suspense>
        </div>
      </SectionDialogBody>
    </SectionDialog>
  );
}

interface SettingsDialogNavProps {
  section: SettingsSection
  sections: readonly SettingsSection[] | undefined
}

function SettingsDialogNav({ section, sections }: SettingsDialogNavProps) {
  const hydrated = useHydrated();
  const scope = useSectionScope();
  const team = useTeam();

  const items = SETTINGS_NAV.filter((item) => !(scope.isAdmin && SETTINGS_ADMIN_HIDDEN.includes(item.id))
    && settingsIsTeamVisible({ ...team, section: item.id })
    && (!sections || sections.includes(item.id))
    && (item.id !== 'desktop' || (hydrated && Boolean(window.__electrobunSendToHost))));

  return (
    <SectionDialogNav
      activeKey={section}
      footer={scope.isAdmin || !import.meta.env.DEV ? undefined : (
        <>
          <Button
            render={<Link to="/lab/avatars" />}
            size="xs"
            variant="link-muted"
          >{m.layout_avatar_lab()}</Button>
          <Button
            render={<Link to="/lab/chat" />}
            size="xs"
            variant="link-muted"
          >{m.layout_lab_chat()}</Button>
        </>
      )}
      header={<SectionDialogNavTitle>{m.settings_title()}</SectionDialogNavTitle>}
      label={m.settings_sections()}
    >
      {items.map((item) => (
        <SectionDialogNavItem isActive={item.id === section} key={item.id}>
          <Link {...scope.settings.section(item.id)} resetScroll={false}>
            <item.icon />
            {item.label()}
          </Link>
        </SectionDialogNavItem>
      ))}
    </SectionDialogNav>
  );
}

interface SettingsDialogSwapProps {
  modelKey: string | undefined
  onBack: () => void
}

function SettingsDialogSwap({ modelKey, onBack }: SettingsDialogSwapProps) {
  const { rpc } = useRpc();
  const { data: bots } = useSuspenseQuery(rpc.bots.list.queryOptions());
  const usage = botModelUsage({ bots }).get(modelKey ?? '');

  useEffect(() => {
    if (!usage) {
      onBack();
    }
  }, [usage, onBack]);

  return usage ? <SettingsModelSwap usage={usage} onClose={onBack} /> : null;
}

interface SettingsDialogSectionProps {
  connection: ConnectionInfo | null
  section: SettingsSection
  view: 'theme' | 'swap' | undefined
  modelKey: string | undefined
  deviceId: string | undefined
  providerId: string | undefined
  isLocked: boolean
  onBack: () => void
}

function SettingsDialogSection({ connection, section, view, modelKey, deviceId, providerId, isLocked, onBack }: SettingsDialogSectionProps) {
  const scope = useSectionScope();
  const team = useTeam();

  return match(section)
    .with('general', () => (view === 'theme' ? <ClientOnly><SettingsThemeCreate onBack={onBack} /></ClientOnly> : (
      <>
        <SettingsGeneral />
        <SettingsAppearance />
      </>
    )))
    .with('chat', () => <SettingsChat />)
    .with('models', () => (view === 'swap' ? <SettingsDialogSwap modelKey={modelKey} onBack={onBack} /> : (
      <SettingsManaged section="models">
        <SettingsProviders
          authTypes={scope.isAdmin ? SETTINGS_ADMIN_AUTH_TYPES : providerAuthType.options}
          signOutId={providerId}
          signOutLink={scope.settings.providerLogout}
          onSignOutClose={onBack}
        />
        {scope.isAdmin ? <SettingsModelsDefault /> : null}
        <SettingsModels />
      </SettingsManaged>
    )))
    .with('tools', () => (
      <div className="flex flex-col gap-8">
        <SettingsToolsPolicy />
        {scope.isAdmin || team.isAdvanced ? <SettingsManaged section="tools"><SettingsTools isReadOnly={isLocked} /></SettingsManaged> : null}
        {scope.isAdmin ? <SettingsManaged section="tools"><SettingsTranscription isReadOnly={isLocked} /></SettingsManaged> : null}
        {scope.isAdmin ? <SettingsManaged section="tools"><SettingsSpeech isReadOnly={isLocked} /></SettingsManaged> : null}
        {scope.isAdmin ? <SettingsManaged section="tools"><SettingsCall isReadOnly={isLocked} /></SettingsManaged> : null}
      </div>
    ))
    .with('secrets', () => (
      <SettingsSecrets
        canRemoveGlobal={scope.isAdmin ? !isLocked : false}
        isModeLocked={isLocked}
        isModeVisible={scope.isAdmin}
      />
    ))
    .with('sources', () => <SettingsManaged section="sources"><SettingsSources /></SettingsManaged>)
    .with('server', () => <SettingsServer />)
    .with('devices', () => (
      <SettingsDevices
        canPair={!scope.isAdmin && !team.isTeam}
        currentDeviceId={connection?.deviceId ?? null}
        revokeId={deviceId}
        revokeLink={scope.settings.deviceRevoke}
        onRevokeClose={onBack}
      />
    ))
    .with('desktop', () => <ClientOnly><SettingsDesktop /></ClientOnly>)
    .exhaustive();
}
