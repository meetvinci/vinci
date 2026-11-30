import { SECRET } from './secret.constants';
import { secretRulesParse } from './secret.utils';
import type { SecretServiceDeps } from '../../types/secret.types';

export async function secretQueryOwnRules({ settings }: SecretServiceDeps) {
  return secretRulesParse(await settings.queries.own({ keys: [SECRET.rulesSetting] }));
}
