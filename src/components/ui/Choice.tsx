'use client';

import { useId, type ReactNode } from 'react';
import { Icon } from './Icon';

export interface ChoiceOption<T extends string | number> {
  value: T;
  label: ReactNode;
  sub?: ReactNode;
  disabled?: boolean;
}

/** Група големи бутони-чипове (radio group) — за време, метод, тема, език. */
export function ChoiceGroup<T extends string | number>({
  label,
  options,
  value,
  onChange,
  columns = 2,
  hideLabel = false,
}: {
  label: string;
  options: ChoiceOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** 'stack3' — един под друг на телефон, три в ред от 640 px (за по-дълги надписи, напр. режимът на темата). */
  columns?: 2 | 3 | 4 | 'stack2' | 'stack3';
  hideLabel?: boolean;
}) {
  const id = useId();
  const cols =
    columns === 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : columns === 3
        ? 'grid-cols-3'
        : columns === 'stack3'
          ? 'grid-cols-1 sm:grid-cols-3'
          : columns === 'stack2'
            ? 'grid-cols-1 min-[400px]:grid-cols-2'
            : 'grid-cols-2';
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={hideLabel ? 'sr-only' : 'mb-2 font-semibold'} id={id}>
        {label}
      </legend>
      <div className={`grid gap-3 ${cols}`}>
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={String(o.value)}
              className={[
                'relative flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 px-3 py-2 text-center transition-colors',
                checked ? 'border-primary bg-primary text-on-primary' : 'border-border bg-surface hover:bg-surface-2',
                o.disabled ? 'cursor-not-allowed opacity-50' : '',
                'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
              ].join(' ')}
            >
              <input
                type="radio"
                className="sr-only"
                name={id}
                checked={checked}
                disabled={o.disabled}
                onChange={() => onChange(o.value)}
              />
              <span className="max-w-full text-lg font-semibold leading-tight [overflow-wrap:break-word] hyphens-auto">{o.label}</span>
              {o.sub ? <span className={`text-lg ${checked ? '' : 'text-muted'}`}>{o.sub}</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Превключвател (вкл./изкл.). */
export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        {hint ? <p className="text-lg text-muted">{hint}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-14 w-24 shrink-0 items-center rounded-full border-2 transition-colors ${
          checked ? 'border-primary bg-primary' : 'border-border bg-surface-2'
        }`}
      >
        <span
          className={`grid h-10 w-10 place-items-center rounded-full shadow transition-transform ${
            checked ? 'translate-x-12 bg-on-primary text-primary' : 'translate-x-1 bg-muted text-surface'
          }`}
        >
          <Icon name={checked ? 'check' : 'x'} size={22} />
        </span>
      </button>
    </div>
  );
}
