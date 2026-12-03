'use client';

import { useRef, useState, type FormEvent } from 'react';
import { api } from '@/client/api';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/client';
import type { MessageKey, TFunction } from '@/i18n';
import { checkAnyPlate, formatPlate, normalizePlate } from '@/lib/plate';
import { formatTime } from '@/lib/time';
import type { InspectorCheckResult, Locale } from '@/types/domain';
import { ResultCard } from './ResultCard';
import { DEMO_PLATES, VERDICT_STYLE } from './verdict';

const MAX_RECENT = 5;

/** Изглед на контрольора: въвеждане на номер и ясен резултат. */
export function InspectorClient() {
  const { t, locale } = useI18n();
  const { config } = useConfig();
  const [input, setInput] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [netError, setNetError] = useState<{ messageKey: MessageKey; plate: string } | null>(null);
  const [result, setResult] = useState<InspectorCheckResult | null>(null);
  const [recent, setRecent] = useState<InspectorCheckResult[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const requestId = useRef(0);

  const focusInput = () => boxRef.current?.querySelector('input')?.focus();

  /** Проверява номер; след отговор полето се изчиства и фокусът се връща в него. */
  async function run(raw: string) {
    const check = checkAnyPlate(raw);
    if (!check.ok) {
      setFieldError(t('fields.invalidPlate'));
      focusInput();
      return;
    }
    setFieldError(null);
    setNetError(null);
    setLoading(true);
    const id = ++requestId.current;
    const res = await api('POST /api/inspector/check', { body: { plate: check.plate } });
    if (id !== requestId.current) return;
    setLoading(false);
    if (!res.ok) {
      setNetError({ messageKey: res.error.messageKey, plate: check.plate });
      return;
    }
    setResult(res.data);
    setRecent((list) => [res.data, ...list.filter((r) => r.plate !== res.data.plate)].slice(0, MAX_RECENT));
    setInput('');
    focusInput();
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void run(input);
  }

  const preview = input.trim() ? formatPlate(normalizePlate(input)) : '';

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div ref={boxRef}>
          <Field
            label={t('inspector.plate')}
            hint={preview || undefined}
            error={fieldError}
            value={input}
            onChange={(e) => {
              setInput(e.target.value.toUpperCase());
              setFieldError(null);
            }}
            autoFocus
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            inputClassName="min-h-18 text-[1.75rem] font-bold uppercase tracking-wider"
          />
        </div>
        <Button type="submit" size="lg" block icon="search" loading={loading}>
          {loading ? t('inspector.checking') : t('inspector.check')}
        </Button>
      </form>

      {config?.demoMode ? (
        <div className="flex flex-wrap gap-2">
          {DEMO_PLATES.map((p) => (
            <Button key={p} size="sm" variant="secondary" disabled={loading} onClick={() => void run(p)}>
              {p}
            </Button>
          ))}
        </div>
      ) : null}

      {netError ? (
        <Alert
          tone="danger"
          live
          title={t(netError.messageKey)}
          action={
            <Button variant="secondary" onClick={() => void run(netError.plate)}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : null}

      <div aria-live="assertive" aria-atomic="true">
        {result ? <ResultCard result={result} t={t} locale={locale} /> : null}
      </div>

      {recent.length > 0 ? (
        <section aria-labelledby="recent-title" className="flex flex-col gap-3">
          <h2 id="recent-title" className="text-xl font-bold">
            {t('inspector.recent')}
          </h2>
          <ul className="flex flex-col gap-2">
            {recent.map((r) => (
              <li key={r.plate}>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void run(r.plate)}
                  className="flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border-2 border-border bg-surface px-4 py-2 text-left text-lg hover:bg-surface-2 disabled:opacity-60"
                >
                  <span className={`inline-flex shrink-0 rounded-full p-1.5 ${VERDICT_STYLE[r.verdict].cls}`}>
                    <Icon name={VERDICT_STYLE[r.verdict].icon} size={20} />
                  </span>
                  <span className="tabular font-bold tracking-wide">{r.plateDisplay}</span>
                  <span className="min-w-0 flex-1 text-lg text-muted">{shortStatus(r, t, locale)}</span>
                  <span className="tabular text-lg text-muted">{formatTime(r.checkedAt, locale)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** Кратък статус на проверка за списъка „Последни проверки“. */
function shortStatus(r: InspectorCheckResult, t: TFunction, locale: Locale): string {
  if (!r.session) return t('inspector.notPaid');
  const time = formatTime(r.session.endAt, locale);
  if (r.verdict === 'EXPIRED') return t('inspector.expired', { time });
  if (r.verdict === 'PAID_SMS_UNVERIFIED') return t('inspector.paidSms', { time });
  return t('inspector.paid', { time });
}
