'use client';

import { useSyncExternalStore } from 'react';
import { ChoiceGroup, Toggle } from '@/components/ui/Choice';
import {
  readLargeText,
  readThemePref,
  saveLargeText,
  saveTheme,
  subscribePrefs,
  type ThemePref,
} from '@/components/platform/theme';
import { useI18n } from '@/i18n/client';
import type { Locale } from '@/types/domain';

/** Избор на език. */
export function LanguageSetting() {
  const { t, locale, setLocale } = useI18n();
  return (
    <ChoiceGroup<Locale>
      label={t('settings.language')}
      hideLabel
      value={locale}
      onChange={setLocale}
      options={[
        { value: 'bg', label: 'Български' },
        { value: 'en', label: 'English' },
      ]}
    />
  );
}

/** Избор на тема: като устройството, светла или тъмна. */
export function ThemeSetting() {
  const { t } = useI18n();
  const theme = useSyncExternalStore(subscribePrefs, readThemePref, () => 'system' as ThemePref);
  return (
    <ChoiceGroup<ThemePref>
      label={t('settings.theme')}
      hideLabel
      columns={3}
      value={theme}
      onChange={saveTheme}
      options={[
        { value: 'system', label: t('settings.themeSystem') },
        { value: 'light', label: t('settings.themeLight') },
        { value: 'dark', label: t('settings.themeDark') },
      ]}
    />
  );
}

/** Превключвател „Голям текст“. */
export function LargeTextSetting() {
  const { t } = useI18n();
  const on = useSyncExternalStore(subscribePrefs, readLargeText, () => false);
  return <Toggle label={t('settings.largeText')} hint={t('settings.largeTextHint')} checked={on} onChange={saveLargeText} />;
}
