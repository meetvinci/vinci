import type { AccountsStartRecord } from '../../types/accounts.types';
import type * as GlobalTypes from '../../types/global.types';

export async function globalQueryIsStarted(deps: GlobalTypes.GlobalServiceDeps, { version, row }: AccountsStartRecord): Promise<boolean> {
  const record = await deps.accounts.queries.startSync().catch(() => null);
  const isFailed = Object.values(deps.state.file.users).some((sections) => Object.values(sections).some(({ sync }) => sync === 'failed'));

  return record?.version === version && row !== null && record.row === row && !isFailed;
}
