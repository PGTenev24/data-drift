import type { ReactNode } from 'react';

/** Стандартна страница: заглавие + съдържание в колона, удобна за четене на голям екран. */
export function Page({
  title,
  actions,
  children,
  wide = false,
  subtitle,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  subtitle?: ReactNode;
}) {
  return (
    <div className={`mx-auto w-full px-4 py-6 sm:px-6 lg:py-10 ${wide ? 'max-w-[90rem]' : 'max-w-2xl'}`}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-1 text-muted">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}
