'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { GpsIntro, type GpsIntroMode } from '@/components/home/GpsIntro';
import { LazyMap } from '@/components/map/LazyMap';
import type { MapFocus } from '@/components/map/MapView';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Alert, EmptyState } from '@/components/ui/Card';
import { Loading } from '@/components/ui/Spinner';
import { ZoneCard } from '@/components/zone/ZoneCard';
import { formatDistance, isNearCity, nearestZone, zoneFullName, zoneShortLabel } from '@/components/zone/labels';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { useConfig } from '@/hooks/useConfig';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useLiveZones } from '@/hooks/useLiveZones';
import { useZones } from '@/hooks/useZones';
import { useI18n } from '@/i18n/client';
import { HOME_CITY, DEMO_LOCATION, GPS_TOLERANCE_METERS } from '@/lib/constants';
import { findZoneNear, labelPoint } from '@/lib/geo';
import type { LocationSource } from '@/types/geo';

export function HomeClient({ top }: { top?: ReactNode }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const { config } = useConfig();
  const { zones: rawZones, error: zonesError, offline, reload } = useZones();
  const { zones, now } = useLiveZones(rawZones);
  const geo = useGeolocation(false);

  const [demo, setDemo] = useState(false);
  const [manualId, setManualId] = useState<string | null>(params.get('zone'));
  const [tilesFailed, setTilesFailed] = useState(false);
  // Няма интерактивна карта (без WebGL2 / ?nowebgl=1 / картата не тръгна) → друга подредба на телефон.
  const [noMap, setNoMap] = useState(false);
  const onNoMap = useCallback(() => setNoMap(true), []);
  const [override, setOverride] = useState<MapFocus | null>(null);
  const [gpsRequest, setGpsRequest] = useState(0);
  // Състояние на разрешението: преди първата заявка към браузъра обясняваме защо ни трябва местоположението.
  const [perm, setPerm] = useState<'checking' | 'prompt' | 'granted' | 'denied' | 'insecure'>('checking');
  const [asked, setAsked] = useState(false); // потребителят е натиснал „Разреши“
  const [forceIntro, setForceIntro] = useState(false); // „Моето място“ при вече избрана зона

  const { locate: geoLocate } = geo;
  useEffect(() => {
    let cancelled = false;
    let status: PermissionStatus | null = null;
    const onChange = () => {
      if (!cancelled && status) setPerm(status.state === 'granted' ? 'granted' : status.state === 'denied' ? 'denied' : 'prompt');
    };
    async function init() {
      if (!navigator.geolocation || !window.isSecureContext) {
        if (!cancelled) setPerm('insecure');
        return;
      }
      let state: PermissionState | 'prompt' = 'prompt'; // Safari/стари браузъри без Permissions API → като 'prompt'
      try {
        status = (await navigator.permissions?.query({ name: 'geolocation' })) ?? null;
        if (status) {
          state = status.state;
          status.addEventListener('change', onChange);
        }
      } catch {
        /* не се поддържа 'geolocation' в Permissions API */
      }
      if (cancelled) return;
      setPerm(state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'prompt');
      // Вече разрешено → браузърът няма да покаже прозорец, затова не е нужно обяснение.
      if (state === 'granted') geoLocate();
    }
    void init();
    return () => {
      cancelled = true;
      status?.removeEventListener('change', onChange);
    };
  }, [geoLocate]);

  const demoPoint = config?.demoLocation ?? DEMO_LOCATION;
  const position = demo ? demoPoint : geo.point;
  const source: LocationSource = demo ? 'DEMO' : 'GPS';

  // Същият толеранс като на сървъра: точка на няколко метра извън ръба пак намира зоната.
  const detected = useMemo(
    () => (zones && position ? findZoneNear(zones, position, GPS_TOLERANCE_METERS) : null),
    [zones, position],
  );
  const manual = useMemo(() => zones?.find((z) => z.id === manualId) ?? null, [zones, manualId]);
  const selected = manual ?? detected;

  // Къде гледа картата: натиснат бутон → избрана зона → първата GPS позиция → цяла България.
  const focus = useMemo<MapFocus>(() => {
    if (override) return override;
    if (manual) return { center: labelPoint(manual.polygon), zoom: 15, key: `zone-${manual.id}` };
    if (geo.point && !demo) return { center: geo.point, zoom: 16, key: `gps-${gpsRequest}` };
    return { center: HOME_CITY.center, zoom: HOME_CITY.zoom, key: 'start' };
  }, [override, manual, geo.point, demo, gpsRequest]);

  // Няма платена зона на точката: най-близката по разстояние до ръба и дали сме в района на града.
  const nearest = useMemo(
    () => (zones && position && !detected ? nearestZone(zones, position) : null),
    [zones, position, detected],
  );
  const nearHome = !!position && !!nearest && isNearCity(position, HOME_CITY.center, nearest);

  function selectZone(id: string) {
    setOverride(null);
    setManualId(id);
    router.replace(`/?zone=${id}`, { scroll: false });
  }

  function chooseDemo() {
    setDemo(true);
    setManualId(null);
    geo.stop();
    setOverride({ center: demoPoint, zoom: 16, key: `demo-${Date.now()}` });
  }

  function startGps() {
    setDemo(false);
    setManualId(null);
    setOverride(null);
    setGpsRequest((n) => n + 1);
    geo.locate();
  }

  function chooseGps() {
    if (perm === 'prompt' && !asked) {
      // Първо обяснение, после браузърният прозорец.
      setForceIntro(true);
      return;
    }
    startGps();
  }

  function allowGps() {
    setAsked(true);
    setForceIntro(false);
    startGps();
  }

  const parkHref = useMemo(() => {
    if (!selected) return null;
    const src: LocationSource = manual ? 'MANUAL' : source;
    const q = new URLSearchParams({ src });
    if (src !== 'MANUAL' && position) {
      q.set('lat', position.lat.toFixed(6));
      q.set('lng', position.lng.toFixed(6));
    }
    return `/park/${selected.id}?${q.toString()}`;
  }, [selected, manual, source, position]);

  const geoError =
    !demo && geo.error
      ? geo.error === 'denied'
        ? t('map.gpsDenied')
        : geo.error === 'timeout'
          ? t('map.gpsTimeout')
          : t('map.gpsUnavailable')
      : null;

  // Кой вариант на обяснението/алтернативата да се покаже (null = нищо).
  const noResult = !selected && !demo && !geo.point && !geo.loading && perm !== 'checking';
  let introMode: GpsIntroMode | null = null;
  if (perm === 'insecure') introMode = noResult ? 'unavailable' : null;
  else if (perm === 'denied' || geo.error === 'denied') introMode = noResult || forceIntro ? 'denied' : null;
  else if (geo.error) introMode = noResult ? 'error' : null;
  else if (perm === 'prompt' && !asked) introMode = forceIntro || noResult ? 'prompt' : null;

  return (
    <div
      className={
        noMap
          ? // Без карта: на телефон обикновена колона, която се превърта (съобщение, картинка, панел, списък).
            'flex flex-col gap-4 pt-4 lg:h-[calc(100dvh-4rem)] lg:flex-row lg:gap-0 lg:pt-0'
          : 'flex h-[calc(100dvh-8rem-1px-env(safe-area-inset-bottom))] flex-col lg:h-[calc(100dvh-4rem)] lg:flex-row'
      }
    >
      <div className={noMap ? 'max-lg:contents lg:relative lg:min-h-[14rem] lg:flex-1' : 'relative min-h-[14rem] flex-1'}>
        {zones ? (
          <LazyMap
            zones={zones}
            selectedId={selected?.id ?? null}
            userPoint={position}
            userAccuracy={demo ? null : geo.accuracy}
            focus={focus}
            ariaLabel={t('map.label')}
            youAreHere={t('map.youAreHere')}
            onSelectZone={(z) => selectZone(z.id)}
            onLocate={perm === 'insecure' || perm === 'denied' ? undefined : chooseGps}
            locating={geo.loading && !demo}
            onTilesFailed={() => setTilesFailed(true)}
            fallbackLayout="home"
            onFallback={onNoMap}
          />
        ) : (
          <div className="grid h-full place-items-center bg-surface-2">
            <Loading label={t('common.loading')} />
          </div>
        )}
        {tilesFailed ? (
          <div className="absolute inset-x-3 top-3 z-[500]">
            <Alert tone="warning">{t('map.tilesFailed')}</Alert>
          </div>
        ) : null}
      </div>

      <aside
        aria-label={t('zone.details')}
        className={`no-print z-[600] flex flex-col gap-4 overflow-y-auto bg-surface p-5 lg:mt-0 lg:max-h-none lg:w-[30rem] lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none xl:w-[32rem] ${
          noMap
            ? 'max-lg:order-3 max-lg:mx-4 max-lg:rounded-2xl max-lg:border max-lg:border-border'
            : 'max-h-[62%] rounded-t-3xl border-t border-border shadow-[0_-8px_24px_rgb(0_0_0/0.12)]'
        }`}
      >
        {noMap ? null : <div aria-hidden className="mx-auto -mt-2 h-1.5 w-12 shrink-0 rounded-full bg-border lg:hidden" />}
        {top}
        {offline ? <Alert tone="warning">{t('offline.banner')}</Alert> : null}
        {zonesError ? (
          <Alert tone="danger" action={<Button variant="secondary" onClick={() => void reload()}>{t('common.retry')}</Button>}>
            {t('errors.NETWORK')}
          </Alert>
        ) : null}

        {introMode ? (
          <GpsIntro mode={introMode} errorText={geoError} onAllow={allowGps} onRetry={startGps} />
        ) : null}

        {selected ? (
          <ZoneCard zone={selected} now={now} parkHref={parkHref} />
        ) : !zones ? null : geo.loading && !demo ? (
          <Loading label={t('map.locating')} />
        ) : introMode ? null : position && nearHome && nearest ? (
          <section aria-labelledby="no-zone" className="flex flex-col gap-3 rounded-2xl border-2 border-border p-4">
            <h2 id="no-zone" className="text-xl font-bold">
              {t('zone.notInZone')}
            </h2>
            <p className="text-lg text-muted">{t('zone.nearestTitle')}</p>
            <div className="flex flex-wrap items-center gap-2">
              <ZoneBadge color={nearest.zone.color} name={zoneShortLabel(nearest.zone, locale)} size="lg" />
              <span className="text-lg" title={zoneFullName(nearest.zone, locale)}>
                {t('zone.nearestAway', { distance: formatDistance(nearest.meters, locale) })}
              </span>
            </div>
            <Button variant="secondary" size="md" icon="location" onClick={() => selectZone(nearest.zone.id)}>
              {t('zone.showOnMap')}
            </Button>
          </section>
        ) : position ? (
          <EmptyState icon="location" title={t('zone.notInZone')}>
            <p className="text-muted">{t('zone.notInZoneHint')}</p>
          </EmptyState>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          {perm !== 'insecure' && perm !== 'denied' ? (
            <Button variant={demo ? 'secondary' : 'primary'} size="md" icon="crosshair" onClick={chooseGps} loading={geo.loading && !demo}>
              {t('map.myLocation')}
            </Button>
          ) : null}
          <Button
            variant={demo ? 'primary' : 'secondary'}
            size="md"
            icon="location"
            onClick={chooseDemo}
            className={perm === 'insecure' || perm === 'denied' ? 'col-span-2' : ''}
          >
            {t('map.demoLocation')}
          </Button>
          {introMode ? null : (
            <ButtonLink href="/zones" variant="ghost" icon="list" className="col-span-2">
              {t('map.zonesList')}
            </ButtonLink>
          )}
        </div>
      </aside>
    </div>
  );
}
