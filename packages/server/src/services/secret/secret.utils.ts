import { secretRules } from '@repo/contracts/universal';
import { SECRET } from './secret.constants';
import type { SettingsRecord } from '../../types/settings.types';

export function secretRulesParse(stored: SettingsRecord[]) {
  return secretRules.parse(JSON.parse(stored.find(({ key }) => key === SECRET.rulesSetting)?.value ?? '[]'));
}
