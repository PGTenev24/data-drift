import type { ReactNode } from 'react';

/**
 * Малки вградени SVG рисунки към стъпките (телефон в профил). Само токени на темата
 * (currentColor = цвят на текста, primary, surface, border) — следват светла/тъмна тема и цветови теми.
 */
function Phone({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 96 128" className="h-auto w-full" aria-hidden="true" focusable="false">
      <rect x="6" y="2" width="84" height="124" rx="12" className="fill-surface stroke-border" strokeWidth="3" />
      <rect x="38" y="7" width="20" height="4" rx="2" className="fill-border" />
      {children}
    </svg>
  );
}

/** Плейсхолдър за ред текст. */
function Line({ x, y, w }: { x: number; y: number; w: number }) {
  return <rect x={x} y={y} width={w} height="5" rx="2.5" className="fill-border" />;
}

/** Адресната лента на браузъра с адреса. */
function AddressBar({ y = 18 }: { y?: number }) {
  return (
    <>
      <rect x="14" y={y} width="68" height="14" rx="7" className="fill-surface-2" />
      <Line x={22} y={y + 4.5} w={34} />
    </>
  );
}

/** Три точки вертикално (меню ⋮). */
function Dots({ x, y, hot = false }: { x: number; y: number; hot?: boolean }) {
  return (
    <g className={hot ? 'fill-primary' : 'fill-muted'}>
      <circle cx={x} cy={y} r="1.8" />
      <circle cx={x} cy={y + 5} r="1.8" />
      <circle cx={x} cy={y + 10} r="1.8" />
    </g>
  );
}

/** Иконата на приложението (квадрат с „P“). */
function AppIcon({ x, y, hot = false }: { x: number; y: number; hot?: boolean }) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width="22"
        height="22"
        rx="6"
        className={hot ? 'fill-primary stroke-text' : 'fill-primary'}
        strokeWidth={hot ? 2 : 0}
      />
      <path
        d={`M${x + 8} ${y + 16.5}V${y + 5.5}h4.2a3.4 3.4 0 0 1 0 6.8H${x + 8}`}
        className="stroke-on-primary"
        fill="none"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** Начален екран с няколко празни иконки и иконата на приложението. */
function HomeScreen() {
  return (
    <Phone>
      {[16, 40, 64].map((x) => (
        <rect key={x} x={x} y="22" width="16" height="16" rx="5" className="fill-surface-2" />
      ))}
      {[16, 40].map((x) => (
        <rect key={x} x={x} y="50" width="16" height="16" rx="5" className="fill-surface-2" />
      ))}
      <AppIcon x={61} y={47} hot />
      {[16, 40, 64].map((x) => (
        <rect key={x} x={x} y="78" width="16" height="16" rx="5" className="fill-surface-2" />
      ))}
    </Phone>
  );
}

/** Android 1: Chrome с адреса. */
export function AndroidOpen() {
  return (
    <Phone>
      <AddressBar />
      <Dots x={76} y={20} />
      <AppIcon x={37} y={52} />
      <Line x={26} y={84} w={44} />
      <Line x={34} y={94} w={28} />
    </Phone>
  );
}

/** Android 2: менюто ⋮ с „Инсталиране“. */
export function AndroidMenu() {
  return (
    <Phone>
      <AddressBar />
      <circle cx="76" cy="25" r="9" className="fill-none stroke-primary" strokeWidth="2.4" />
      <Dots x={76} y={20} hot />
      <rect x="34" y="38" width="52" height="58" rx="6" className="fill-surface stroke-border" strokeWidth="2" />
      <Line x={40} y={46} w={36} />
      <rect x="37" y="58" width="46" height="14" rx="4" className="fill-primary" />
      <rect x="42" y="63.5" width="30" height="4" rx="2" className="fill-on-primary" />
      <Line x={40} y={80} w={30} />
    </Phone>
  );
}

/** Android 3 и iPhone 3: приложението на началния екран. */
export function HomeIcon() {
  return <HomeScreen />;
}

/** iPhone 1: Safari с адреса и лента отдолу. */
export function IosOpen() {
  return (
    <Phone>
      <AddressBar y={86} />
      <AppIcon x={37} y={30} />
      <Line x={26} y={62} w={44} />
      <rect x="6" y="104" width="84" height="22" rx="12" className="fill-surface-2" />
      <Line x={20} y={113} w={10} />
      <Line x={66} y={113} w={10} />
    </Phone>
  );
}

/** iPhone 2: бутонът „Сподели“ (квадрат със стрелка нагоре) в долната лента. */
export function IosShare() {
  return (
    <Phone>
      <AddressBar y={86} />
      <Line x={26} y={30} w={44} />
      <Line x={34} y={42} w={28} />
      <rect x="6" y="104" width="84" height="22" rx="12" className="fill-surface-2" />
      <Line x={18} y={113} w={10} />
      <circle cx="48" cy="115" r="12" className="fill-none stroke-primary" strokeWidth="2.4" />
      <path
        d="M48 120V108m0 0-4 4m4-4 4 4M43 111h-2v9h14v-9h-2"
        className="stroke-primary"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x={68} y={113} w={10} />
    </Phone>
  );
}

/** iPhone 3: листът „Сподели“ с реда „Добави към началния екран“. */
export function IosAdd() {
  return (
    <Phone>
      <rect x="6" y="40" width="84" height="86" rx="12" className="fill-surface-2" />
      <Line x={18} y={50} w={40} />
      <rect x="12" y="62" width="72" height="16" rx="5" className="fill-surface" />
      <Line x={34} y={67.5} w={30} />
      <rect x="12" y="82" width="72" height="18" rx="5" className="fill-primary" />
      <rect x="17" y="86" width="10" height="10" rx="2.5" className="fill-none stroke-on-primary" strokeWidth="1.8" />
      <path d="M22 88.5v5m-2.5-2.5h5" className="stroke-on-primary" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="33" y="89" width="42" height="4" rx="2" className="fill-on-primary" />
      <rect x="12" y="104" width="72" height="12" rx="5" className="fill-surface" />
      <Line x={34} y={107.5} w={30} />
    </Phone>
  );
}
