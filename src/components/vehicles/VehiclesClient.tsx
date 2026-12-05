'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/client/api';
import { Button } from '@/components/ui/Button';
import { Alert, Card, EmptyState } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { Loading } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import type { VehicleDTO } from '@/types/domain';
import { AddVehicleForm } from './AddVehicleForm';

export function VehiclesClient() {
  const { t } = useI18n();
  const [vehicles, setVehicles] = useState<VehicleDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<VehicleDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api('GET /api/vehicles');
    if (res.ok) setVehicles(res.data.vehicles);
    else setError(t(res.error.messageKey));
  }, [t]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function remove() {
    if (!toDelete) return;
    setDeleting(true);
    const res = await api('DELETE /api/vehicles/:id', { params: { id: toDelete.id } });
    setDeleting(false);
    setToDelete(null);
    if (!res.ok) {
      setError(t(res.error.messageKey));
      return;
    }
    setVehicles((list) => list?.filter((v) => v.id !== toDelete.id) ?? null);
  }

  return (
    <div className="flex flex-col gap-6">
      {error ? (
        <Alert tone="danger" live>
          {error}
        </Alert>
      ) : null}
      {status ? (
        <Alert tone="success" live>
          {status}
        </Alert>
      ) : null}

      {vehicles === null ? (
        !error ? <Loading label={t('common.loading')} /> : null
      ) : vehicles.length === 0 ? (
        <EmptyState icon="car" title={t('vehicles.empty')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {vehicles.map((v) => (
            <li key={v.id}>
              <Card className="flex items-center gap-4 !p-4">
                {/* Иконата е украса: на много тесен екран отстъпва място на номера и името на колата. */}
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-surface-2 max-[399px]:hidden">
                  <Icon name="car" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xl font-bold tracking-wide tabular">{v.plateDisplay}</p>
                  {v.nickname ? <p className="text-muted">{v.nickname}</p> : null}
                </div>
                <Button
                  variant="ghost"
                  icon="trash"
                  onClick={() => setToDelete(v)}
                  aria-label={`${t('common.delete')} ${v.plateDisplay}`}
                >
                  <span className="hidden sm:inline">{t('common.delete')}</span>
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <h2 className="mb-4 text-xl font-bold">{t('vehicles.add')}</h2>
        <AddVehicleForm
          onAdded={(v) => {
            setVehicles((list) => [...(list ?? []), v]);
            setStatus(t('vehicles.saved'));
            setError(null);
          }}
        />
      </Card>

      <Dialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t('vehicles.deleteTitle', { plate: toDelete?.plateDisplay ?? '' })}
        actions={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" icon="trash" loading={deleting} onClick={() => void remove()}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {t('vehicles.deleteText')}
      </Dialog>
    </div>
  );
}
