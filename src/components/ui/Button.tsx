import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
type Size = 'md' | 'lg' | 'sm';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:brightness-110 shadow-sm',
  success: 'bg-success text-on-success hover:brightness-110 shadow-sm',
  danger: 'bg-danger text-on-danger hover:brightness-110',
  secondary: 'bg-surface text-text border-2 border-border hover:bg-surface-2',
  ghost: 'bg-transparent text-primary hover:bg-surface-2',
};

const SIZES: Record<Size, string> = {
  sm: 'min-h-11 px-4 text-base gap-2',
  md: 'min-h-14 px-5 text-lg gap-2',
  lg: 'min-h-18 px-6 text-xl gap-3',
};

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', block = false, extra = '') {
  return [
    'inline-flex items-center justify-center rounded-2xl font-semibold transition-[filter,background-color] duration-150',
    'disabled:opacity-60 disabled:cursor-not-allowed select-none text-center leading-tight',
    VARIANTS[variant],
    SIZES[size],
    block ? 'w-full' : '',
    extra,
  ].join(' ');
}

interface CommonProps {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  icon?: IconName;
  children?: ReactNode;
}

export function Button({
  variant,
  size,
  block,
  icon,
  loading,
  children,
  className = '',
  disabled,
  type = 'button',
  ...rest
}: CommonProps & { loading?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, block, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  block,
  icon,
  children,
  className = '',
  ...rest
}: CommonProps & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass(variant, size, block, className)} {...rest}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </Link>
  );
}
