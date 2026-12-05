'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { api, type ClientError } from '@/client/api';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Alert, Card } from '@/components/ui/Card';
import { ChoiceGroup, Toggle } from '@/components/ui/Choice';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Loading, Spinner } from '@/components/ui/Spinner';
import { MapErrorBoundary } from '@/components/map/MapErrorBoundary';
import { useMapCapability } from '@/components/map/useMapCapability';
import { ZoneBoundaryInput } from './ZoneBoundaryInput';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { reloadZones } from '@/hooks/useZones';
import { useResolvedTheme } from '@/hooks/useTheme';
import { useI18n } from '@/i18n/client';
import { STEP_CHOICES, ZONE_COLOR_KEYS } from '@/lib/constants';
import { formatMinutes } from '@/lib/session';
import { isEditableGeometry } from '@/lib/map-geometry';
import { statusAfterEdit } from '@/lib/zone-status';
import type { FieldErrorKey } from '@/types/api';
import type { ZoneColorKey, ZoneDTO } from '@/types/domain';
import type { GeoJsonPolygon, LatLng } from '@/types/geo';
import type { Weekday } from '@/types/schedule';
import {
  WEEKDAYS,
  buildInput,
  emptyForm,
  formFromZone,
  pointCount,
  validateForm,
  type DayForm,
  type ZoneForm,
} from './zoneForm';

const ZoneDrawMap = dynamic(() => import('./ZoneDrawMap'), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-surface-2 text-muted">
      <Spinner size={32} />
    </div>
  ),
});

/** Имена на цветовете — цветът винаги върви с текст. */
const COLOR_NAMES: Record<ZoneColorKey, { bg: string; en: string }> = {
  blue: { bg: 'Синя', en: 'Blue' },
  green: { bg: 'Зелена', en: 'Green' },
  yellow: { bg: 'Жълта', en: 'Yellow' },
  red: { bg: 'Червена', en: 'Red' },
  orange: { bg: 'Оранжева', en: 'Orange' },
  purple: { bg: 'Лилава', en: 'Purple' },
};

type Errors = Record<string, FieldErrorKey>;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-5">
      <h2 className="text-2xl font-bold">{title}</h2>
      {children}
    </Card>
  );
}

function ErrorText({ children }: { children?: string | null }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-lg font-medium text-danger">
      {children}
    </p>
  );
}

/* ═══════════════════════ Зареждане на зоните ═══════════════════════ */

interface LoadState {
  zones: ZoneDTO[] | null;
  error: ClientError | null;
  loading: boolean;
}

export function ZoneEditor({ zoneId, center, zoom }: { zoneId: string | null; center: LatLng; zoom: number }) {
  const { t } = useI18n();
  const [state, setState] = useState<LoadState>({ zones: null, error: null, loading: true });

  const load = useCallback(async () => {
    const res = await api('GET /api/admin/zones');
    setState(
      res.ok ? { zones: res.data.zones, error: null, loading: false } : { zones: null, error: res.error, loading: false },
    );
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const retry = () => {
    setState({ zones: null, error: null, loading: true });
    void load();
  };

  const { zones, error, loading } = state;
  if (loading) return <Loading label={t('common.loading')} />;
  if (!zones) {
    return (
      <Alert
        tone="danger"
        live
        title={error ? t(error.messageKey) : t('common.error')}
        action={
          <Button variant="secondary" size="sm" onClick={retry}>
            {t('common.retry')}
          </Button>
        }
      />
    );
  }

  const zone = zoneId ? (zones.find((z) => z.id === zoneId) ?? null) : null;
  if (zoneId && !zone) {
    return (
      <Alert
        tone="danger"
        live
        title={t('errors.NOT_FOUND')}
        action={
          <ButtonLink href="/admin/zones" variant="secondary" size="sm" icon="chevronLeft">
            {t('admin.zones')}
          </ButtonLink>
        }
      />
    );
  }

  return (
    <ZoneFormView
      key={zoneId ?? 'new'}
      zone={zone}
      others={zones.filter((z) => z.id !== zoneId)}
      center={center}
      zoom={zoom}
    />
  );
}

/* ═══════════════════════ Формата ═══════════════════════ */

function ZoneFormView({
  zone,
  others,
  center,
  zoom,
}: {
  zone: ZoneDTO | null;
  others: ZoneDTO[];
  center: LatLng;
  zoom: number;
}) {
  const { t, locale } = useI18n();
  const theme = useResolvedTheme();
  const router = useRouter();
  const colorGroupId = useId();

  const [form, setForm] = useState<ZoneForm>(() => (zone ? formFromZone(zone) : emptyForm()));
  const [errors, setErrors] = useState<Errors>({});
  const [general, setGeneral] = useState<ClientError | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [drawKey, setDrawKey] = useState(0);
  // Без WebGL2 картата не се зарежда изобщо; ако тръгне и се провали — същият запасен вариант (текстово поле).
  const capability = useMapCapability();
  const [mapFailed, setMapFailed] = useState(false);
  const mapMode = mapFailed ? 'fallback' : capability;

  const set = (patch: Partial<ZoneForm>) => setForm((f) => ({ ...f, ...patch }));
  const setDay = (day: Weekday, patch: Partial<DayForm>) =>
    setForm((f) => ({ ...f, days: { ...f.days, [day]: { ...f.days[day], ...patch, touched: true } } }));
  const err = (key: string) => (errors[key] ? t(errors[key]) : null);

  const polygonPoints = pointCount(form.polygon);

  const onPolygon = useCallback((polygon: GeoJsonPolygon) => {
    setForm((f) => ({ ...f, polygon }));
    setErrors((e) => {
      if (!e.polygon) return e;
      const { polygon: _removed, ...rest } = e;
      void _removed;
      return rest;
    });
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const found = validateForm(form);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setGeneral({ code: 'VALIDATION_FAILED', messageKey: 'errors.VALIDATION_FAILED' });
      return;
    }
    setErrors({});
    setGeneral(null);
    setSaving(true);
    const body = buildInput(form);
    const res = zone
      ? await api('PATCH /api/admin/zones/:id', { params: { id: zone.id }, body })
      : await api('POST /api/admin/zones', { body });
    if (res.ok) {
      await reloadZones();
      router.push('/admin/zones?msg=saved');
      return;
    }
    setSaving(false);
    setGeneral(res.error);
    setErrors(res.error.fields ?? {});
  };

  const remove = async () => {
    if (!zone) return;
    setDeleting(true);
    const res = await api('DELETE /api/admin/zones/:id', { params: { id: zone.id } });
    if (res.ok) {
      await reloadZones();
      router.push(`/admin/zones?msg=${res.data.mode}`);
      return;
    }
    setDeleting(false);
    setConfirmOpen(false);
    setGeneral(res.error);
  };

  // Сверена зона, която тази форма би свалила до ДЕМО (същото правило като на сървъра).
  const willDowngrade =
    zone?.dataStatus === 'OFFICIAL' &&
    (() => {
      const next = buildInput(form);
      return statusAfterEdit('OFFICIAL', zone, next) === 'DEMO';
    })();

  const colorName = (k: ZoneColorKey) => COLOR_NAMES[k][locale];
  const smsError = err('sms') ?? null;

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* Карта */}
      <div className="order-first flex flex-col gap-4 xl:sticky xl:top-24 xl:order-none xl:col-start-2 xl:row-start-1 xl:self-start">
        <Section title={t('admin.form.polygon')}>
          {mapMode === 'fallback' ? (
            // Без WebGL2 (или картата не тръгна) — границата се въвежда като GeoJSON.
            <ZoneBoundaryInput polygon={form.polygon} onChange={onPolygon} />
          ) : (
            <>
              <p className="text-lg text-muted">{t('admin.form.drawHint')}</p>
              {form.polygon && !isEditableGeometry(form.polygon) ? (
                <p className="text-lg">{t('admin.form.readOnlyBoundary')}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-4">
                <Button variant={form.polygon ? 'secondary' : 'primary'} icon="pencil" onClick={() => setDrawKey((k) => k + 1)}>
                  {form.polygon ? t('admin.form.redraw') : t('admin.form.draw')}
                </Button>
                <p className="tabular text-lg font-semibold" aria-live="polite">
                  {t('admin.form.points', { n: polygonPoints })}
                </p>
              </div>
            </>
          )}
          <ErrorText>{err('polygon')}</ErrorText>
          {mapMode === 'fallback' ? null : (
            <div className="h-[26rem] overflow-hidden rounded-2xl border-2 border-border xl:h-[calc(100dvh-20rem)] xl:min-h-[26rem]">
              {mapMode === 'checking' ? (
                <div className="grid h-full w-full place-items-center bg-surface-2 text-muted">
                  <Spinner size={32} />
                </div>
              ) : (
                <MapErrorBoundary fallback={null} onError={() => setMapFailed(true)}>
                  <ZoneDrawMap
                    // Светла ↔ тъмна подложка: картата се прави наново (слоевете на terra-draw не оцеляват смяна на стила).
                    key={theme}
                    polygon={form.polygon}
                    color={form.color}
                    others={others}
                    center={center}
                    zoom={zoom}
                    drawKey={drawKey}
                    onChange={onPolygon}
                    ariaLabel={t('admin.form.polygon')}
                    onUnavailable={() => setMapFailed(true)}
                  />
                </MapErrorBoundary>
              )}
            </div>
          )}
        </Section>
      </div>

      {/* Полета */}
      <div className="flex min-w-0 flex-col gap-6 xl:col-start-1 xl:row-start-1">
        <Section title={t('admin.form.name')}>
          <Field
            label={t('admin.form.name')}
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
            error={err('name')}
            autoComplete="off"
            maxLength={80}
          />
          <Field
            label={
              <>
                {t('admin.form.nameEn')} <span className="font-normal text-muted">({t('common.optional')})</span>
              </>
            }
            value={form.nameEn}
            onChange={(e) => set({ nameEn: e.target.value })}
            error={err('nameEn')}
            autoComplete="off"
            maxLength={80}
          />

          <fieldset aria-describedby={err('color') ? `${colorGroupId}-err` : undefined}>
            <legend className="mb-2 font-semibold">{t('admin.form.color')}</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {ZONE_COLOR_KEYS.map((k) => {
                const checked = form.color === k;
                return (
                  <label
                    key={k}
                    className={`relative flex min-h-14 cursor-pointer items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
                      checked ? 'border-primary bg-surface-2' : 'border-border bg-surface hover:bg-surface-2'
                    }`}
                  >
                    <input
                      type="radio"
                      name={colorGroupId}
                      className="sr-only"
                      checked={checked}
                      onChange={() => set({ color: k })}
                    />
                    <ZoneBadge color={k} name={colorName(k)} />
                    {checked ? <Icon name="check" size={22} className="shrink-0 text-primary" /> : null}
                  </label>
                );
              })}
            </div>
            <div id={`${colorGroupId}-err`}>
              <ErrorText>{err('color')}</ErrorText>
            </div>
            <div className="mt-3">
              <ZoneBadge color={form.color} name={form.name.trim() || colorName(form.color)} size="lg" />
            </div>
          </fieldset>
        </Section>

        <Section title={t('admin.colPrice')}>
          <Field
            label={t('admin.form.price')}
            value={form.price}
            onChange={(e) => set({ price: e.target.value })}
            error={err('priceCentsPerHour')}
            inputMode="decimal"
            autoComplete="off"
            suffix={<span className="text-lg font-semibold">€</span>}
            inputClassName="tabular"
          />
          <ChoiceGroup
            label={t('admin.form.step')}
            columns={3}
            value={form.step}
            onChange={(step) => set({ step })}
            options={STEP_CHOICES.map((m) => ({ value: m as number, label: formatMinutes(m, locale) }))}
          />
          <ErrorText>{err('stepMinutes')}</ErrorText>
          <Field
            label={t('admin.form.max')}
            value={form.max}
            onChange={(e) => set({ max: e.target.value })}
            error={err('maxMinutes')}
            inputMode="numeric"
            autoComplete="off"
            inputClassName="tabular"
          />
        </Section>

        <Section title={t('admin.form.methods')}>
          <Toggle label={t('admin.form.card')} checked={form.card} onChange={(card) => set({ card })} />
          <Toggle label={t('admin.form.sms')} checked={form.sms} onChange={(sms) => set({ sms })} />
          <ErrorText>{err('supportsDirect')}</ErrorText>
          {form.sms ? (
            <div className="flex flex-col gap-4 rounded-2xl border-2 border-border p-4">
              <ErrorText>{smsError}</ErrorText>
              <Field
                label={t('admin.form.smsNumber')}
                value={form.smsNumber}
                onChange={(e) => set({ smsNumber: e.target.value })}
                error={err('sms.number')}
                inputMode="numeric"
                autoComplete="off"
                inputClassName="tabular"
              />
              <Field
                label={t('admin.form.smsFormat')}
                value={form.smsFormat}
                onChange={(e) => set({ smsFormat: e.target.value })}
                error={err('sms.format')}
                autoComplete="off"
              />
              <Field
                label={t('admin.form.smsMinutes')}
                value={form.smsMinutes}
                onChange={(e) => set({ smsMinutes: e.target.value })}
                error={err('sms.minutesPerMessage')}
                inputMode="numeric"
                autoComplete="off"
                inputClassName="tabular"
              />
            </div>
          ) : null}
          <hr className="border-border" />
          <Toggle label={t('admin.form.active')} checked={form.active} onChange={(active) => set({ active })} />
        </Section>

        <Section title={t('admin.form.schedule')}>
          <ErrorText>{err('schedule')}</ErrorText>
          <ul className="flex flex-col gap-5">
            {WEEKDAYS.map((d) => {
              const day = form.days[d];
              const dayError = Object.keys(errors).find((k) => k.startsWith(`schedule.weekly.${d}`));
              const dayName = t(`zone.weekdays.${d}`);
              return (
                <li key={d} className="flex flex-col gap-3 border-b border-border pb-5 last:border-0 last:pb-0">
                  <Toggle
                    label={dayName}
                    hint={day.paid ? t('admin.form.dayPaid') : t('admin.form.dayFree')}
                    checked={day.paid}
                    onChange={(paid) => setDay(d, { paid })}
                  />
                  {day.paid ? (
                    <div className="grid max-w-md grid-cols-2 gap-3">
                      <Field
                        type="time"
                        label={
                          <>
                            {t('admin.form.from')}
                            <span className="sr-only"> ({dayName})</span>
                          </>
                        }
                        value={day.from}
                        onChange={(e) => setDay(d, { from: e.target.value })}
                      />
                      <Field
                        type="time"
                        label={
                          <>
                            {t('admin.form.to')}
                            <span className="sr-only"> ({dayName})</span>
                          </>
                        }
                        value={day.to}
                        onChange={(e) => setDay(d, { to: e.target.value })}
                      />
                    </div>
                  ) : null}
                  {!day.touched && day.original.length > 1 ? (
                    <p className="tabular text-lg text-muted">
                      {day.original.map((r) => `${r.from}–${r.to}`).join(', ')}
                    </p>
                  ) : null}
                  {dayError ? <ErrorText>{err(dayError)}</ErrorText> : null}
                </li>
              );
            })}
          </ul>
          <hr className="border-border" />
          <Toggle
            label={t('admin.form.holidaysFree')}
            checked={form.holidaysFree}
            onChange={(holidaysFree) => set({ holidaysFree })}
          />
        </Section>

        {willDowngrade ? (
          <Alert tone="warning" live>
            {t('admin.form.downgradeWarning')}
          </Alert>
        ) : null}

        {general ? <Alert tone="danger" live title={t(general.messageKey)} /> : null}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Button type="submit" size="lg" icon="check" loading={saving} className="sm:min-w-56">
            {saving ? t('common.saving') : t('common.save')}
          </Button>
          <ButtonLink href="/admin/zones" variant="secondary" size="lg">
            {t('common.cancel')}
          </ButtonLink>
          {zone ? (
            <Button
              variant="danger"
              size="lg"
              icon="trash"
              className="sm:ml-auto"
              disabled={saving}
              onClick={() => setConfirmOpen(true)}
            >
              {t('common.delete')}
            </Button>
          ) : null}
        </div>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => (deleting ? undefined : setConfirmOpen(false))}
        title={t('admin.form.deleteTitle')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={deleting}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" icon="trash" loading={deleting} onClick={remove}>
              {t('common.delete')}
            </Button>
          </>
        }
      >
        {t('admin.form.deleteText')}
      </Dialog>
    </form>
  );
}
