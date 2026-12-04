'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/client/api';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { useI18n } from '@/i18n/client';
import { checkPlate, formatPlate } from '@/lib/plate';
import type { VehicleDTO } from '@/types/domain';

/** Добавяне на кола. Номерът се проверява и в браузъра, и на сървъра. */
export function AddVehicleForm({ onAdded, compact = false }: { onAdded: (v: VehicleDTO) => void; compact?: boolean }) {
  const { t } = useI18n();
  const [plate, setPlate] = useState('');
  const [nickname, setNickname] = useState('');
  const [isForeign, setIsForeign] = useState(false);
  const [plateError, setPlateError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = plate.trim() ? checkPlate(plate, isForeign) : null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!check?.ok) {
      setPlateError(t('fields.invalidPlate'));
      return;
    }
    setBusy(true);
    const res = await api('POST /api/vehicles', {
      body: { plate, nickname: nickname.trim() || null, isForeign },
    });
    setBusy(false);
    if (!res.ok) {
      setError(t(res.error.messageKey));
      return;
    }
    setPlate('');
    setNickname('');
    setPlateError(null);
    onAdded(res.data.vehicle);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Field
        label={t('vehicles.plate')}
        placeholder={t('vehicles.platePlaceholder')}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint={compact ? 'done' : 'next'}
        value={plate}
        onChange={(e) => {
          setPlate(e.target.value);
          setPlateError(null);
        }}
        inputClassName="uppercase tabular text-xl tracking-wider"
        hint={check?.ok && !isForeign ? formatPlate(check.plate) : t('park.addPlateHint')}
        error={plateError}
        required
      />
      {!compact ? (
        <Field
          label={
            <>
              {t('vehicles.nickname')} <span className="font-normal text-muted">({t('common.optional')})</span>
            </>
          }
          placeholder={t('vehicles.nicknamePlaceholder')}
          value={nickname}
          maxLength={40}
          autoCapitalize="sentences"
          enterKeyHint="done"
          onChange={(e) => setNickname(e.target.value)}
        />
      ) : null}
      <label className="flex min-h-14 items-center gap-3">
        <input
          type="checkbox"
          className="h-6 w-6 accent-[var(--primary)]"
          checked={isForeign}
          onChange={(e) => setIsForeign(e.target.checked)}
        />
        <span>{t('vehicles.foreign')}</span>
      </label>
      {error ? (
        <Alert tone="danger" live>
          {error}
        </Alert>
      ) : null}
      <Button type="submit" icon="plus" loading={busy} block={compact}>
        {compact ? t('park.addPlate') : t('vehicles.add')}
      </Button>
    </form>
  );
}
