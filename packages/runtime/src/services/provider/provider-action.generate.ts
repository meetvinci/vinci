import { clampThinkingLevel } from '@earendil-works/pi-ai/models';
import { log } from '@repo/logger/server';
import { PROVIDER } from './provider.constants';
import type * as ProviderTypes from '../../types/provider.types';

export async function providerActionGenerate(
  { models }: ProviderTypes.ProviderServiceDeps,
  { provider, modelId, thinkingLevel, systemPrompt, prompt, signal }: ProviderTypes.ProviderGenerateParams,
): Promise<string | null> {
  try {
    const model = (await models.getAvailable(provider)).find(({ id }) => id === modelId);

    if (!model) {
      return null;
    }

    const level = clampThinkingLevel(model, thinkingLevel);

    const reply = await models.completeSimple(model, {
      systemPrompt,
      messages: [{ role: 'user', content: prompt, timestamp: Date.now() }],
    }, {
      maxTokens: PROVIDER.generateMaxTokens,
      reasoning: level === 'off' ? undefined : level,
      signal: AbortSignal.any([AbortSignal.timeout(PROVIDER.generateTimeoutMs), ...(signal ? [signal] : [])]),
    });

    const text = reply.content.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('').trim();

    return reply.stopReason === 'stop' && text ? text : null;
  } catch (error) {
    log.warn({
      tag: 'provider',
      message: 'Model request failed',
      error: error instanceof Error ? error.name : 'unknown',
    });

    return null;
  }
}
