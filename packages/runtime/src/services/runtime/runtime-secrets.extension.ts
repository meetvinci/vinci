import { defineExtension, hook, section, ToolTask } from '@earendil-works/pi-durable';
import * as m from '@repo/i18n/messages';
import type { RuntimeSecretsParams } from '../../types/runtime.types';

export function runtimeSecretsExtension({ secrets }: RuntimeSecretsParams) {
  return defineExtension({
    name: 'bots.secrets',
    sections: [section('secrets', async () => {
      const rules = await secrets.queries.rules();

      return rules.length === 0 ? undefined : [m.ui_secret_prompt(), ...rules.map(({ name, hosts }) => `$${name}: ${hosts.join(', ')}`)].join('\n');
    })],
    hooks: [hook(ToolTask, {
      afterTool: async (_call, result) => {
        if (!result.output) {
          return result;
        }

        const { structuredOutput: _unchecked, ...withheld } = result;

        // SAFETY: Pi skips a throwing hook and keeps the output unredacted, so an output that cannot be checked for secret values is withheld.
        return Promise.all(result.output.map(async (part) => (part.type === 'text' ? { ...part, text: await secrets.queries.redact({ text: part.text }) } : part)))
          .then((output) => ({ ...result, output }))
          .catch(() => ({ ...withheld, isError: true, output: [{ type: 'text' as const, text: m.ui_secret_redact_unavailable() }] }));
      },
    })],
  });
}
