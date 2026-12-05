import type { ReactNode } from 'react';
import type { TFunction } from '@/i18n/types';
import { AndroidMenu, AndroidOpen, HomeIcon, IosAdd, IosOpen, IosShare } from './Illustrations';

export type InstallPlatform = 'android' | 'ios';

function steps(platform: InstallPlatform, t: TFunction): { text: string; art: ReactNode }[] {
  if (platform === 'ios') {
    return [
      { text: t('install.ios1'), art: <IosOpen /> },
      { text: t('install.ios2'), art: <IosShare /> },
      { text: t('install.ios3'), art: <IosAdd /> },
    ];
  }
  return [
    { text: t('install.android1'), art: <AndroidOpen /> },
    { text: t('install.android2'), art: <AndroidMenu /> },
    { text: t('install.android3'), art: <HomeIcon /> },
  ];
}

/** Три стъпки със снимка. Не ползва куки и състояние — работи и на сървъра, и в диалог. */
export function InstallGuide({ platform, t, compact = false }: { platform: InstallPlatform; t: TFunction; compact?: boolean }) {
  return (
    <ol className="flex flex-col gap-4">
      {steps(platform, t).map((s, i) => (
        <li key={i} className="flex flex-wrap items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold text-on-primary"
          >
            {i + 1}
          </span>
          {/* min-w: при тесен екран и голям текст картинката минава на нов ред, вместо да смачка текста. */}
          <span className="min-w-[9rem] flex-1 text-lg">{s.text}</span>
          <span className={`ml-auto shrink-0 ${compact ? 'w-16' : 'w-14 sm:w-24'}`}>{s.art}</span>
        </li>
      ))}
    </ol>
  );
}
