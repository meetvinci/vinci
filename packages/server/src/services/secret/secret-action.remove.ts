import { SECRET } from './secret.constants';
import { secretRulesParse } from './secret.utils';
import type { SecretServiceDeps } from '../../types/secret.types';
import type { SecretRemoveInput } from '@repo/contracts/universal';

export async function secretActionRemove(deps: SecretServiceDeps, { name }: SecretRemoveInput) {
  await deps.settings.actions.update({
    key: SECRET.rulesSetting,
    change: (stored) => JSON.stringify(secretRulesParse(stored).filter((rule) => rule.name !== name)),
  });
  await deps.credentials.actions.set({ key: `${SECRET.credentialPrefix}${name}`, value: null });
}
