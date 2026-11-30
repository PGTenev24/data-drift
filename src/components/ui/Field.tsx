'use client';

import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

const inputCls =
  'w-full min-h-14 rounded-xl border-2 border-border bg-surface px-4 text-lg text-text placeholder:text-muted/70 focus:border-primary aria-[invalid=true]:border-danger';

/** Поле с етикет, подсказка и грешка, свързани за екранни четци. */
export function Field({
  label,
  hint,
  error,
  className = '',
  inputClassName = '',
  suffix,
  ...rest
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  inputClassName?: string;
  suffix?: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          className={`${inputCls} ${inputClassName}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...rest}
        />
        {suffix}
      </div>
      {hint ? (
        <p id={hintId} className="text-base text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const inputClass = inputCls;
