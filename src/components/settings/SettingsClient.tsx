'use client';

import { useId, useSyncExternalStore, type CSSProperties } from 'react';
import { ChoiceGroup, Toggle } from '@/components/ui/Choice';
import { Icon } from '@/components/ui/Icon';
import {
  readAccentPref,
  readLargeText,
  readThemePref,
  saveAccent,
  saveLargeText,
  saveTheme,
  subscribePrefs,
  type ThemePref,
} from '@/components/platform/theme';
import { useI18n } from '@/i18n/client';
import type { MessageKey } from '@/i18n';
import { ACCENTS, DEFAULT_ACCENT, tokens, type Accent } from '@/lib/themes';
import type { Locale } from '@/types/domain';

/** Избор на език. */
export function LanguageSetting() {
  const { t, locale, setLocale } = useI18n();
  return (
    <ChoiceGroup<Locale>
      label={t('settings.language')}
      hideLabel
      columns="stack2"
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
      columns="stack3"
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

const ACCENT_LABEL: Record<Accent, MessageKey> = {
  blue: 'settings.accentBlue',
  green: 'settings.accentGreen',
  purple: 'settings.accentPurple',
  orange: 'settings.accentOrange',
  pink: 'settings.accentPink',
  contrast: 'settings.accentContrast',
};

/**
 * Избор на цвят на приложението: радио група от големи плочки (кръг в цвета + винаги видим текст).
 * Избраната плочка е с дебела рамка и „отметка“ в кръга — не само с цвят.
 */
export function AccentSetting() {
  const { t } = useI18n();
  const id = useId();
  const accent = useSyncExternalStore(subscribePrefs, readAccentPref, () => DEFAULT_ACCENT);
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">{t('settings.accent')}</legend>
      <div className="accent-grid grid grid-cols-2 gap-3 sm:grid-cols-3">
        {ACCENTS.map((a) => {
          const checked = a === accent;
          const light = tokens(a, 'light');
          const dark = tokens(a, 'dark');
          const swatch = {
            '--sw-l': light.primary,
            '--sw-on-l': light.onPrimary,
            '--sw-d': dark.primary,
            '--sw-on-d': dark.onPrimary,
          } as CSSProperties;
          return (
            <label
              key={a}
              data-accent-option={a}
              className={[
                'accent-tile relative flex min-h-20 min-w-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl bg-surface px-3 py-3 text-center transition-colors hover:bg-surface-2',
                checked ? 'border-4 border-text' : 'border-2 border-border',
                'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
              ].join(' ')}
            >
              <input
                type="radio"
                className="sr-only"
                name={id}
                value={a}
                checked={checked}
                onChange={() => saveAccent(a)}
              />
              <span
                aria-hidden
                style={swatch}
                className="accent-swatch grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-text"
              >
                {checked ? <Icon name="check" size={28} /> : null}
              </span>
              <span className="max-w-full text-lg font-semibold leading-tight [overflow-wrap:break-word] hyphens-auto">{t(ACCENT_LABEL[a])}</span>
            </label>
          );
        })}
      </div>
      <p className="text-lg text-muted">{t('settings.accentHint')}</p>
    </fieldset>
  );
}

/** Превключвател „Голям текст“. */
export function LargeTextSetting() {
  const { t } = useI18n();
  const on = useSyncExternalStore(subscribePrefs, readLargeText, () => false);
  return <Toggle label={t('settings.largeText')} hint={t('settings.largeTextHint')} checked={on} onChange={saveLargeText} />;
}
