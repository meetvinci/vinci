import { SECRET } from './secret.constants';
import { secretRulesParse } from './secret.utils';
import type { SecretServiceDeps } from '../../types/secret.types';

// SAFETY: own secrets come first, then global ones, which win when two share a name, so a global secret is never shadowed by an own one. While the section follows global settings these are the template's; otherwise the copies kept with the owner's.
export async function secretQueryRules({ settings }: SecretServiceDeps) {
  const [shared, own] = await Promise.all([
    settings.queries.get({ keys: [SECRET.rulesSetting] }),
    settings.queries.own({ keys: [SECRET.rulesSetting] }),
  ]);

  const global = secretRulesParse(shared.at(0)?.value).filter(({ isGlobal }) => isGlobal === true);
  const names = new Set(global.map(({ name }) => name));

  return [...secretRulesParse(own.at(0)?.value).filter(({ name, isGlobal }) => isGlobal !== true && !names.has(name)), ...global];
}
