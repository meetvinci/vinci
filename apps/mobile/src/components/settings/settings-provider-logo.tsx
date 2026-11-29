import { botModelBrand } from '@repo/client/client';
import { match } from 'ts-pattern';
import { BotBrandLogo } from '@/components/bots/bot-brand-logo';

interface SettingsProviderLogoProps {
  providerId: string;
}

export function SettingsProviderLogo({ providerId }: SettingsProviderLogoProps) {
  return match(providerId)
    .with('openrouter', 'cursor', (brand) => <BotBrandLogo brand={brand} />)
    .otherwise(() => <BotBrandLogo brand={botModelBrand({ providerId, modelId: '' })} />);
}
