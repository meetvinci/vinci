import { SECRET } from './secret.constants';
import { secretRulesParse } from './secret.utils';
import type { SecretServiceDeps } from '../../types/secret.types';
import type { SecretSaveInput } from '@repo/contracts/universal';

export async function secretActionSave(deps: SecretServiceDeps, { name, hosts, value }: SecretSaveInput) {
  await deps.credentials.actions.set({ key: `${SECRET.credentialPrefix}${name}`, value });
  await deps.settings.actions.update({
    key: SECRET.rulesSetting,
    change: (stored) => JSON.stringify([...secretRulesParse(stored).filter((rule) => rule.name !== name), { name, hosts }]),
  });
}
