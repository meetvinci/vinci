import { secretRules } from '@repo/contracts/universal';

export function secretRulesParse(stored: string | undefined) {
  return secretRules.parse(JSON.parse(stored ?? '[]'));
}
