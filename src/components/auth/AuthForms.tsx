'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useState, type FormEvent } from 'react';
import { api } from '@/client/api';
import { Button } from '@/components/ui/Button';
import { Alert, Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { useI18n } from '@/i18n/client';
import type { MessageKey } from '@/i18n';
import { safeNextPath } from '@/lib/url';

/** Вход и връщане към ?next= — само към страница от същия сайт (виж safeNextPath). */
function useLogin() {
  const router = useRouter();
  const nextParam = useSearchParams().get('next');
  return async (email: string, password: string) => {
    const res = await signIn('credentials', { email, password, redirect: false });
    if (!res || res.error) return false;
    router.replace(safeNextPath(nextParam, window.location.origin));
    router.refresh();
    return true;
  };
}

const DEMO: { email: string; label: MessageKey }[] = [
  { email: 'user@demo.bg', label: 'auth.demoUser' },
  { email: 'admin@demo.bg', label: 'auth.demoAdmin' },
  { email: 'inspector@demo.bg', label: 'auth.demoInspector' },
];

export function LoginForm({ showDemo }: { showDemo: boolean }) {
  const { t } = useI18n();
  const login = useLogin();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function run(e: string, p: string, key: string) {
    setBusy(key);
    setError(null);
    try {
      if (!(await login(e, p))) setError(t('errors.INVALID_CREDENTIALS'));
    } catch {
      setError(t('errors.NETWORK'));
    } finally {
      setBusy(null);
    }
  }

  function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    void run(email, password, 'form');
  }

  return (
    <div className="flex flex-col gap-6">
      {params.get('next') ? <Alert>{t('auth.loginNeeded')}</Alert> : null}
      <Card>
        <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
          <Field
            label={t('auth.email')}
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label={t('auth.password')}
            type="password"
            autoComplete="current-password"
            enterKeyHint="go"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error ? (
            <Alert tone="danger" live>
              {error}
            </Alert>
          ) : null}
          <Button type="submit" block loading={busy === 'form'} disabled={!!busy}>
            {busy === 'form' ? t('auth.loggingIn') : t('auth.loginButton')}
          </Button>
          <p className="text-center">
            {t('auth.noAccount')}{' '}
            <Link href="/register" className="inline-flex min-h-14 items-center font-semibold text-primary underline underline-offset-4">
              {t('auth.registerLink')}
            </Link>
          </p>
        </form>
      </Card>

      {showDemo ? (
        <Card>
          <h2 className="text-xl font-bold">{t('auth.demoAccounts')}</h2>
          <p className="mb-4 text-muted">{t('auth.demoHint')}</p>
          <div className="grid gap-3">
            {DEMO.map((d) => (
              <Button
                key={d.email}
                variant="secondary"
                block
                loading={busy === d.email}
                disabled={!!busy}
                onClick={() => void run(d.email, 'demo1234', d.email)}
                className="!justify-between flex-wrap gap-x-3 gap-y-1 text-left"
              >
                {/* На тесен телефон имейлът минава на нов ред, вместо да излиза извън екрана. */}
                <span>{t(d.label)}</span>
                <span className="min-w-0 break-all text-lg font-normal text-muted">{d.email}</span>
              </Button>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

export function RegisterForm() {
  const { t } = useI18n();
  const login = useLogin();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    const res = await api('POST /api/auth/register', { body: form });
    if (!res.ok) {
      setBusy(false);
      const fe: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.error.fields ?? {})) fe[k] = t(v);
      setErrors(fe);
      setError(t(res.error.messageKey));
      return;
    }
    if (!(await login(form.email, form.password))) setError(t('errors.INTERNAL'));
    setBusy(false);
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Card>
      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        <Field label={t('auth.name')} autoComplete="name" autoCapitalize="words" enterKeyHint="next" required value={form.name} onChange={set('name')} error={errors.name} />
        <Field
          label={t('auth.email')}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          required
          value={form.email}
          onChange={set('email')}
          error={errors.email}
        />
        <Field
          label={t('auth.password')}
          type="password"
          autoComplete="new-password"
          enterKeyHint="go"
          required
          minLength={8}
          hint={t('auth.passwordHint')}
          value={form.password}
          onChange={set('password')}
          error={errors.password}
        />
        {error ? (
          <Alert tone="danger" live>
            {error}
          </Alert>
        ) : null}
        <Button type="submit" block loading={busy}>
          {busy ? t('auth.registering') : t('auth.registerButton')}
        </Button>
        <p className="text-center">
          {t('auth.haveAccount')}{' '}
          <Link href="/login" className="inline-flex min-h-14 items-center font-semibold text-primary underline underline-offset-4">
            {t('auth.loginLink')}
          </Link>
        </p>
      </form>
    </Card>
  );
}
