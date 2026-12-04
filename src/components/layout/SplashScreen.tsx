'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { STORAGE } from '@/lib/constants';

/** Колко най-малко се вижда началният екран, за да не премигне (ms). */
const MIN_VISIBLE_MS = 700;
/** Продължителността на избледняването в splash.css (ms). */
const FADE_OUT_MS = 400;

/**
 * Начален екран при първото отваряне в сесията: логото „пада“ като карфица, буквата P се изписва
 * и екранът избледнява, щом приложението е готово (след хидратацията на React).
 * Рисува се на сървъра, така че се вижда веднага, още преди JavaScript. Скриптът в layout.tsx
 * слага data-splash="seen", ако вече е показван в тази сесия — тогава CSS го скрива веднага.
 * Ако JavaScript не тръгне, CSS анимацията го скрива сама след 2,5 s (виж splash.css).
 */
export function SplashScreen() {
  const { t } = useI18n();
  const [phase, setPhase] = useState<'show' | 'leaving' | 'gone'>('show');

  // Изчаква минималното време от началото на зареждането, после пуска избледняването.
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE.splashSeen, '1');
    } catch {
      /* частен прозорец без sessionStorage — просто ще се покаже пак следващия път */
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wait = reduce ? 0 : Math.max(0, MIN_VISIBLE_MS - performance.now());
    const leave = window.setTimeout(() => setPhase('leaving'), wait);
    const gone = window.setTimeout(() => setPhase('gone'), wait + (reduce ? 0 : FADE_OUT_MS));
    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(gone);
    };
  }, []);

  if (phase === 'gone') return null;
  return (
    <div className={`splash${phase === 'leaving' ? ' splash--leaving' : ''}`} aria-hidden="true">
      <svg className="splash__logo" viewBox="0 0 512 512" width="96" height="96">
        <rect width="512" height="512" rx="112" fill="#1749C9" />
        <ellipse className="splash__shadow" cx="256" cy="470" rx="56" ry="12" fill="#fff" opacity=".35" />
        <g className="splash__pin">
          <path d="M256 456C256 456 128 318 128 226a128 128 0 0 1 256 0c0 92-128 230-128 230Z" fill="#fff" />
          <path
            className="splash__letter"
            d="M226 300V158h38a38 38 0 0 1 0 76h-38"
            fill="none"
            stroke="#1749C9"
            strokeWidth="34"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
          />
        </g>
      </svg>
      <p className="splash__name">{t('app.name')}</p>
    </div>
  );
}
