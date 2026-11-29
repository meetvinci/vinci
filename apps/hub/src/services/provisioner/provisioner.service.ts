import { provisionerRemoved, provisionerReply, provisionerStates } from '../../types/provisioner.types';
import { provisionerDriverRequest } from './provisioner.driver';
import type * as ProvisionerTypes from '../../types/provisioner.types';

export function makeProvisionerService({ url, token }: ProvisionerTypes.ProvisionerServiceParams) {
  const deps: ProvisionerTypes.ProvisionerServiceDeps = { config: url && token ? { url, token } : null };

  return {
    queries: {
      isConfigured: () => deps.config !== null,
      states: async () => new Map(Object.entries((await provisionerDriverRequest(deps.config, {
        method: 'GET',
        path: '/states',
        schema: provisionerStates,
      })).states)),
    },
    actions: {
      apply: async ({ id }: ProvisionerTypes.ProvisionerApplyParams) => {
        await provisionerDriverRequest(deps.config, {
          method: 'POST',
          path: '/apply',
          body: id === undefined ? {} : { id },
          schema: provisionerReply,
        });
      },
      forgetFirstPassword: () => provisionerDriverRequest(deps.config, {
        method: 'DELETE',
        path: '/admin-password',
        schema: provisionerRemoved,
      }),
    },
  };
}

export type ProvisionerService = ReturnType<typeof makeProvisionerService>;
