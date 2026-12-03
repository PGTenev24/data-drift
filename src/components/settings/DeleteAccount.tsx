'use client';

import { signOut } from 'next-auth/react';
import { useState } from 'react';
import { api } from '@/client/api';
import { clearPrivateCaches } from '@/client/offline';
import { Alert } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { useI18n } from '@/i18n/client';

/** „Изтрий профила и данните“: диалог с повторно въвеждане на имейла, после изход и начална страница. */
export function DeleteAccount({ email }: { email: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const matches = typed.trim().toLowerCase() === email.toLowerCase();

  const close = () => {
    if (busy) return;
    setOpen(false);
    setTyped('');
    setFailed(false);
  };

  const remove = async () => {
    setBusy(true);
    setFailed(false);
    const res = await api('DELETE /api/me', { body: { email: typed } });
    if (!res.ok) {
      setBusy(false);
      setFailed(true);
      return;
    }
    // Сесията вече сочи към несъществуващ потребител; изходът чисти бисквитката,
    // а офлайн копията на страниците (с името на потребителя) се трият преди това.
    await clearPrivateCaches();
    await signOut({ redirectTo: '/' });
  };

  return (
    <>
      <p>{t('account.text')}</p>
      <p className="text-muted">{t('account.activeWarning')}</p>
      <Button variant="danger" icon="trash" block onClick={() => setOpen(true)}>
        {t('account.button')}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={t('account.confirmTitle')}
        actions={
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              {t('account.cancel')}
            </Button>
            <Button variant="danger" onClick={remove} disabled={!matches} loading={busy}>
              {busy ? t('account.deleting') : t('account.confirm')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p>{t('account.confirmText', { email })}</p>
          <Field
            label={t('account.emailLabel')}
            type="email"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          {failed ? <Alert tone="danger" live>{t('account.error')}</Alert> : null}
        </div>
      </Dialog>
    </>
  );
}
